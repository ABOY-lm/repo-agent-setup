import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runUpdate } from '../src/update/index.ts';
import { readyInstalled } from './helpers/ready.ts';
import { hashOf, treeHash } from './helpers/temp.ts';

test('unchanged files are updated when the template changes', async () => {
  const root = await readyInstalled();
  const result = await runUpdate(root, { forceTemplates: { '.opencode/agents/reviewer.md': 'changed' } });
  assert.ok(result.changed.includes('.opencode/agents/reviewer.md'));
});

test('a modified file is kept and a proposal is written', async () => {
  const root = await readyInstalled();
  appendFileSync(join(root, 'docs/agents/architecture.md'), '\nlocal edit\n');
  const result = await runUpdate(root, { forceTemplates: { 'docs/agents/architecture.md': 'new' } });
  assert.ok(result.conflicts.some((conflict) => conflict.path === 'docs/agents/architecture.md'));
  assert.ok(existsSync(join(root, 'docs/agents/architecture.md.agent-setup-new')));
  assert.match(readFileSync(join(root, 'docs/agents/architecture.md'), 'utf8'), /local edit/);
});

test('dry-run update writes nothing', async () => {
  const root = await readyInstalled();
  const before = treeHash(root);
  await runUpdate(root, { dryRun: true, forceTemplates: { 'docs/agents/setup.md': 'new' } });
  assert.equal(treeHash(root), before);
});

test('--prune deletes only retired unmodified artifacts', async () => {
  const root = await readyInstalled();
  const manifest = JSON.parse(readFileSync(join(root, '.agent-setup-manifest.json'), 'utf8'));
  manifest.files.push({ path: '.agents/skills/old-skill/SKILL.md', kind: 'file', hash: `sha256:${hashOf('old')}`, template: 'old' });
  writeFileSync(join(root, '.agent-setup-manifest.json'), JSON.stringify(manifest));
  mkdirSync(join(root, '.agents/skills/old-skill'), { recursive: true });
  writeFileSync(join(root, '.agents/skills/old-skill/SKILL.md'), 'old');
  const result = await runUpdate(root, { prune: true });
  assert.ok(result.retired.includes('.agents/skills/old-skill/SKILL.md'));
  assert.equal(existsSync(join(root, '.agents/skills/old-skill/SKILL.md')), false);
});

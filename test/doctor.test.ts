import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { diagnose, fix } from '../src/doctor/index.ts';
import { readyInstalled } from './helpers/ready.ts';

test('a healthy install reports no errors', async () => {
  const root = await readyInstalled();
  const diagnostics = await diagnose(root, {});
  assert.deepEqual(diagnostics.filter((diagnostic) => diagnostic.severity === 'error'), []);
});

test('missing skill directory and broken reference are errors', async () => {
  const root = await readyInstalled();
  rmSync(join(root, '.agents/skills/verification'), { recursive: true });
  appendFileSync(join(root, '.agents/skills/codebase-context/SKILL.md'), '\n[ref](references/nope.md)\n');
  const ids = (await diagnose(root, {})).filter((diagnostic) => diagnostic.severity === 'error').map((diagnostic) => diagnostic.id);
  assert.ok(ids.includes('skill-missing'));
  assert.ok(ids.includes('skill-reference-missing'));
});

test('a manifest entry outside managed roots is an error', async () => {
  const root = await readyInstalled();
  const manifest = JSON.parse(readFileSync(join(root, '.agent-setup-manifest.json'), 'utf8'));
  manifest.files.push({ path: 'src/index.ts', kind: 'file', hash: 'sha256:00', template: 'x' });
  writeFileSync(join(root, '.agent-setup-manifest.json'), JSON.stringify(manifest));
  assert.ok((await diagnose(root, {})).some((diagnostic) => diagnostic.id === 'manifest-outside-roots'));
});

test('a secret in a generated file is an error that never prints the value', async () => {
  const root = await readyInstalled();
  appendFileSync(join(root, 'docs/agents/setup.md'), '\nkey sk-ant-api03-REALSECRETVALUE\n');
  const diagnostic = (await diagnose(root, {})).find((item) => item.id === 'secret-detected');
  assert.ok(diagnostic);
  assert.ok(!diagnostic.message.includes('REALSECRETVALUE'));
});

test('--fix restores a missing symlink and removes stale proposals', async () => {
  const root = await readyInstalled('claude');
  rmSync(join(root, '.claude/skills/verification'));
  writeFileSync(join(root, 'AGENTS.md.agent-setup-new'), 'x');
  await fix(root, await diagnose(root, {}));
  assert.ok(lstatSync(join(root, '.claude/skills/verification')).isSymbolicLink());
  assert.equal(existsSync(join(root, 'AGENTS.md.agent-setup-new')), false);
});

test('a skill without an eval case file is an error', async () => {
  const root = await readyInstalled();
  rmSync(join(root, 'docs/agents/evals/verification.yaml'));
  assert.ok((await diagnose(root, {})).some((diagnostic) => diagnostic.id === 'skill-eval-missing' && diagnostic.severity === 'error'));
});

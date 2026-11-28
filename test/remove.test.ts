import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runRemove } from '../src/remove/index.ts';
import { runInstall } from '../src/install/index.ts';
import { readyInstalled, readyRepo } from './helpers/ready.ts';
import { treeHash } from './helpers/temp.ts';

test('removes managed files and restores the tree', async () => {
  const root = await readyRepo('next');
  const before = treeHash(root);
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  const result = await runRemove(root, { yes: true });
  assert.ok(result.removed.includes('AGENTS.md'));
  assert.equal(treeHash(root), before);
});

test('keeps user-modified files and unrelated files', async () => {
  const root = await readyInstalled();
  appendFileSync(join(root, 'AGENTS.md'), '\nnote\n');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'user.ts'), 'export {}\n');
  const result = await runRemove(root, { yes: true });
  assert.ok(result.kept.includes('AGENTS.md'));
  assert.ok(existsSync(join(root, 'src', 'user.ts')));
});

test('removes our block from a shared file and leaves the rest', async () => {
  const root = await readyInstalled();
  writeFileSync(join(root, 'AGENTS.md'), '# Mine\n\n<!-- BEGIN:repo-agent-setup -->\nx\n<!-- END:repo-agent-setup -->\n');
  await runRemove(root, { yes: true });
  assert.equal(readFileSync(join(root, 'AGENTS.md'), 'utf8').trim(), '# Mine');
});

test('symlinks are removed only when they point at the recorded target', async () => {
  const root = await readyInstalled('claude');
  rmSync(join(root, '.claude/skills/verification'), { force: true });
  symlinkSync('/elsewhere', join(root, '.claude/skills/verification'));
  const result = await runRemove(root, { yes: true });
  assert.ok(lstatSync(join(root, '.claude/skills/verification')).isSymbolicLink());
  assert.ok(result.warnings.some((warning) => warning.includes('verification')));
});

test('--purge-analysis keeps the profile unless --purge-profile is given', async () => {
  const root = await readyInstalled();
  await runRemove(root, { yes: true, purgeAnalysis: true });
  assert.ok(existsSync(join(root, '.agent-setup/project-profile.yaml')));
  assert.equal(existsSync(join(root, '.agent-setup/facts.md')), false);
});

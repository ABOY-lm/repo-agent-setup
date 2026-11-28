import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertManagedPath } from '../src/core/paths.ts';
import { readManifest, runInstall } from '../src/install/index.ts';
import { createFixture } from './helpers/fixtures.ts';
import { readyRepo } from './helpers/ready.ts';
import { changedFiles, json, readManifestText, tempRepo, treeHash } from './helpers/temp.ts';

test('install writes only allowlisted paths and a manifest', async () => {
  const root = await readyRepo('next');
  const result = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  assert.equal(result.status, 'ok');
  for (const path of changedFiles(root)) assertManagedPath(root, path);
  assert.equal((await readManifest(root))?.profile, 'web');
  assert.ok(existsSync(join(root, 'AGENTS.md')));
  assert.ok(existsSync(join(root, '.agent-setup/project-profile.yaml')));
});

test('install writes the committed profile yaml when only a discovery state exists', async () => {
  const root = tempRepo();
  createFixture('next', root);
  mkdirSync(join(root, '.agent-setup'), { recursive: true });
  writeFileSync(join(root, '.agent-setup/discovery-state.json'), JSON.stringify({ profile: 'web', clients: { primary: 'opencode', optional: [] }, answers: {}, openQuestions: [], confidence: 0.95, contradictions: [] }));
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  assert.ok(existsSync(join(root, '.agent-setup/project-profile.yaml')));
});

test('dry-run performs no writes', async () => {
  const root = await readyRepo('next');
  const before = treeHash(root);
  await runInstall(root, { profile: 'web', dryRun: true, yes: true, client: 'opencode' });
  assert.equal(treeHash(root), before);
});

test('--yes without a complete profile exits 3 and lists missing ids', async () => {
  const root = tempRepo();
  createFixture('next', root);
  await assert.rejects(runInstall(root, { profile: 'web', client: 'opencode', yes: true }), (error: { code?: number; message?: string }) => error.code === 3 && /P-0/.test(error.message ?? ''));
});

test('user edits outside the block survive re-install', async () => {
  const root = await readyRepo('next');
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  appendFileSync(join(root, 'AGENTS.md'), '\nMy own note.\n');
  const result = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  assert.equal(result.status, 'ok');
  assert.match(readFileSync(join(root, 'AGENTS.md'), 'utf8'), /My own note\./);
});

test('an existing AGENTS.md without our block is appended to, not replaced', async () => {
  const root = await readyRepo('next');
  writeFileSync(join(root, 'AGENTS.md'), '# House rules\n\nBe kind.\n');
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  const text = readFileSync(join(root, 'AGENTS.md'), 'utf8');
  assert.ok(text.startsWith('# House rules'));
  assert.match(text, /BEGIN:repo-agent-setup/);
});

test('a colliding user skill is reported, and --adopt leaves it unmanaged', async () => {
  const root = await readyRepo('next');
  mkdirSync(join(root, '.agents/skills/verification'), { recursive: true });
  writeFileSync(join(root, '.agents/skills/verification/SKILL.md'), '---\nname: verification\ndescription: Use when mine\n---\nmine\n');
  const blocked = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false, adopt: false });
  assert.equal(blocked.status, 'needs-attention');
  assert.ok(blocked.conflicts.some((conflict) => conflict.path === '.agents/skills/verification'));
  const adopted = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false, adopt: true });
  assert.equal(adopted.status, 'ok');
  assert.match(readFileSync(join(root, '.agents/skills/verification/SKILL.md'), 'utf8'), /mine/);
  assert.equal((await readManifest(root))?.files.some((file) => file.path.startsWith('.agents/skills/verification')), false);
});

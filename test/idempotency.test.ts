import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInstall } from '../src/install/index.ts';
import { readyRepo } from './helpers/ready.ts';
import { readManifestText, treeHash } from './helpers/temp.ts';

test('second install is a no-op with identical manifest', async () => {
  const root = await readyRepo('next');
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  const first = readManifestText(root);
  const result = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  assert.deepEqual(result.changed, []);
  assert.equal(readManifestText(root), first);
});

test('dry-run does not touch the manifest', async () => {
  const root = await readyRepo('next');
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  const before = readManifestText(root);
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false, dryRun: true });
  assert.equal(readManifestText(root), before);
  assert.equal(treeHash(root).length, 64);
});

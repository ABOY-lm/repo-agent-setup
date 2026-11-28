import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import { main } from '../src/cli.ts';
import { runInstall } from '../src/install/index.ts';
import { runUpdate } from '../src/update/index.ts';
import { readyInstalled, readyRepo } from './helpers/ready.ts';
import { hashOf } from './helpers/temp.ts';

function io(): { out: string[]; err: string[]; api: { out: (s: string) => void; err: (s: string) => void } } {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, api: { out: (s) => { out.push(s); }, err: (s) => { err.push(s); } } };
}

test('--force requires a confirm token matching the manifest', async () => {
  const root = await readyInstalled();
  appendFileSync(join(root, 'docs/agents/architecture.md'), '\nuser note\n');
  const before = io();
  const denied = await main(['install', root, '--profile', 'library', '--client', 'opencode', '--force'], before.api);
  assert.equal(denied, 3);
  assert.match(before.err.join('\n'), /confirm-token/);
  assert.match(readFileSync(join(root, 'docs/agents/architecture.md'), 'utf8'), /user note/);

  const after = io();
  const manifest = JSON.parse(readFileSync(join(root, '.agent-setup-manifest.json'), 'utf8'));
  const allowed = await main(['install', root, '--profile', 'library', '--client', 'opencode', '--force', '--confirm-token', manifest.profile], after.api);
  assert.equal(allowed, 0);
  const backup = join(root, '.agent-setup/backup');
  assert.ok(existsSync(backup));
  assert.ok(readdirSync(backup).length > 0);
});

test('unrelated opencode.jsonc edits do not create a false user-modified conflict', async () => {
  const root = await readyInstalled();
  const configPath = join(root, 'opencode.jsonc');
  const configText = readFileSync(configPath, 'utf8');
  writeFileSync(configPath, configText.replace(/\n}\s*$/, ',\n  // my note\n  "myKey": "mine"\n}\n'));
  const config = parseJsonc(readFileSync(configPath, 'utf8')) as Record<string, unknown>;
  assert.equal(config.myKey, 'mine');
  const result = await runInstall(root, { profile: 'library', client: 'opencode', yes: true, mcp: false });
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.conflicts, []);
  assert.equal((parseJsonc(readFileSync(join(root, 'opencode.jsonc'), 'utf8')) as Record<string, unknown>).myKey, 'mine');
});

test('--prune --force never deletes a user-modified retired artifact', async () => {
  const root = await readyInstalled();
  const manifest = JSON.parse(readFileSync(join(root, '.agent-setup-manifest.json'), 'utf8'));
  manifest.files.push({ path: '.agents/skills/old-skill/SKILL.md', kind: 'file', hash: `sha256:${hashOf('old')}`, template: 'old' });
  writeFileSync(join(root, '.agent-setup-manifest.json'), JSON.stringify(manifest));
  mkdirSync(join(root, '.agents/skills/old-skill'), { recursive: true });
  writeFileSync(join(root, '.agents/skills/old-skill/SKILL.md'), 'user edited');
  await runUpdate(root, { prune: true, force: true });
  assert.ok(existsSync(join(root, '.agents/skills/old-skill/SKILL.md')));
});

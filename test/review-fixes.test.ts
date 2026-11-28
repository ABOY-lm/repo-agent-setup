import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import { applyPlan } from '../src/core/plan.ts';
import { diagnose } from '../src/doctor/index.ts';
import { generateAdapter } from '../src/generate/adapters/index.ts';
import { runInstall } from '../src/install/index.ts';
import { runRemove } from '../src/remove/index.ts';
import { runUpdate } from '../src/update/index.ts';
import { profileFor } from './helpers/ready.ts';
import { readyRepo, readyInstalled } from './helpers/ready.ts';
import { tempRepo } from './helpers/temp.ts';

test('claude symlink target resolves inside the repository', async () => {
  const link = generateAdapter('claude', { profile: profileFor('web'), skills: ['verification'], clients: ['claude'] })
    .find((artifact) => artifact.path === '.claude/skills/verification');
  assert.equal(link?.content, '../../.agents/skills/verification');

  const root = await readyRepo('next');
  await runInstall(root, { profile: 'web', client: 'claude', yes: true, mcp: false });
  const abs = join(root, '.claude/skills/verification');
  assert.ok(lstatSync(abs).isSymbolicLink());
  assert.ok(realpathSync(abs).startsWith(realpathSync(root)));
  assert.ok(existsSync(join(abs, 'SKILL.md')));
});

test('doctor reports a healthy claude install without symlink warnings', async () => {
  const root = await readyInstalled('claude');
  const diagnostics = await diagnose(root, {});
  assert.deepEqual(diagnostics.filter((d) => d.severity === 'error'), []);
  assert.deepEqual(diagnostics.filter((d) => d.id.startsWith('symlink')).map((d) => d.id), []);
});

test('remove deletes claude links that still point at the recorded target', async () => {
  const root = await readyInstalled('claude');
  const result = await runRemove(root, { yes: true });
  assert.ok(result.removed.includes('.claude/skills/verification'));
  assert.equal(existsSync(join(root, '.claude/skills/verification')), false);
});

test('a foreign file at a claude skill path is a conflict, never deleted', async () => {
  const root = await readyRepo('next');
  const abs = join(root, '.claude/skills/verification');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(join(root, '.claude/skills'), { recursive: true });
  writeFileSync(abs, 'user content');
  const result = await runInstall(root, { profile: 'web', client: 'claude', yes: true, mcp: false });
  assert.equal(result.status, 'needs-attention');
  assert.ok(result.conflicts.some((entry) => entry.path === '.claude/skills/verification'));
  assert.equal(readFileSync(abs, 'utf8'), 'user content');
});

test('dry-run never writes the committed profile', async () => {
  const root = tempRepo();
  mkdirSync(join(root, '.agent-setup'), { recursive: true });
  writeFileSync(join(root, '.agent-setup/discovery-state.json'), JSON.stringify({
    profile: 'web', clients: { primary: 'opencode', optional: [] }, answers: {},
    openQuestions: [], confidence: 0.95, contradictions: [],
  }));
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, dryRun: true, mcp: false });
  assert.equal(existsSync(join(root, '.agent-setup/project-profile.yaml')), false);
});

test('--purge-profile deletes the committed profile', async () => {
  const root = await readyInstalled();
  await runRemove(root, { yes: true, purgeProfile: true });
  assert.equal(existsSync(join(root, '.agent-setup/project-profile.yaml')), false);
});

test('--yes accepts a committed profile in a fresh CI checkout', async () => {
  const root = await readyRepo('next');
  rmSync(join(root, '.agent-setup/discovery-state.json'), { force: true });
  const result = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  assert.equal(result.status, 'ok');
  assert.ok(existsSync(join(root, '.agent-setup/project-profile.yaml')));
});

test('secret content is refused before any bytes are written', async () => {
  const root = tempRepo();
  await assert.rejects(
    applyPlan(root, [{ kind: 'write', path: 'AGENTS.md', content: 'token ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }]),
    /secret/i,
  );
  assert.equal(existsSync(join(root, 'AGENTS.md')), false);
});

test('update conflict proposals for root-level managed files are writable', async () => {
  const root = await readyInstalled();
  writeFileSync(join(root, 'AGENTS.md'), '<!-- BEGIN:repo-agent-setup -->\nuser edit\n<!-- END:repo-agent-setup -->\n');
  const result = await runUpdate(root, {});
  assert.ok(result.proposals.includes('AGENTS.md.agent-setup-new'));
  assert.ok(existsSync(join(root, 'AGENTS.md.agent-setup-new')));
});

test('MCP enabled in the profile is installed and --no-mcp suppresses it', async () => {
  const root = await readyRepo('next');
  const { readFileSync: read, stringify } = { readFileSync: readFileSync, stringify: (await import('yaml')).stringify };
  const profilePath = join(root, '.agent-setup/project-profile.yaml');
  const profile = (await import('yaml')).parse(read(profilePath, 'utf8')) as Record<string, unknown>;
  profile.agents = { ...(profile.agents as object), mcp: [{ name: 'context7', reason: 'docs', enabled: true }] };
  writeFileSync(profilePath, stringify(profile));
  const result = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: true });
  assert.equal(result.status, 'ok');
  const config = parseJsonc(readFileSync(join(root, 'opencode.jsonc'), 'utf8')) as Record<string, unknown>;
  assert.ok((config.mcp as { servers: Record<string, unknown> }).servers.context7);

  const root2 = await readyRepo('next');
  const profile2 = (await import('yaml')).parse(read(join(root2, '.agent-setup/project-profile.yaml'), 'utf8')) as Record<string, unknown>;
  profile2.agents = { ...(profile2.agents as object), mcp: [{ name: 'context7', reason: 'docs', enabled: true }] };
  writeFileSync(join(root2, '.agent-setup/project-profile.yaml'), stringify(profile2));
  await runInstall(root2, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  const config2 = parseJsonc(readFileSync(join(root2, 'opencode.jsonc'), 'utf8')) as Record<string, unknown>;
  assert.deepEqual((config2.mcp as { servers: Record<string, unknown> }).servers, {});
});

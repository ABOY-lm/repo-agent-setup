import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runValidator } from './helpers/exec.ts';
import { tempRepo } from './helpers/temp.ts';

async function generatedFixture(): Promise<string> {
  const root = tempRepo();
  const directories = ['.agents/skills/codebase-context', '.agents/skills/verification', '.opencode/agents', 'scripts', 'docs/agents'];
  for (const dir of directories) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, 'AGENTS.md'), '# Rules\n');
  writeFileSync(join(root, '.agents/skills/codebase-context/SKILL.md'), '---\nname: codebase-context\ndescription: Use when orienting\n---\nbody\n');
  writeFileSync(join(root, '.agents/skills/verification/SKILL.md'), '---\nname: verification\ndescription: Use when checking\n---\nbody\n');
  writeFileSync(join(root, '.opencode/agents/reviewer.md'), '---\npermissions:\n  - {action: edit, resource: "*", effect: deny}\n  - {action: shell, resource: "*", effect: deny}\n---\nreview\n');
  writeFileSync(join(root, 'scripts/validate-agent-setup.mjs'), readFileSync('src/templates/validate-agent-setup.mjs'));
  const manifest = {
    schemaVersion: 1, setupVersion: '0.1.0', generatedAt: '2026-01-01T00:00:00.000Z', profile: 'web',
    clients: { primary: 'opencode', optional: [] }, target: { name: 'fixture', commit: null },
    files: [{ path: 'AGENTS.md', kind: 'managed-block', hash: 'sha256:00', template: 'agents-md' }],
    symlinks: [], skills: [{ id: 'codebase-context', path: '.agents/skills/codebase-context', source: 'generated' }, { id: 'verification', path: '.agents/skills/verification', source: 'generated' }],
    mcp: [], validators: { commands: ['node scripts/validate-agent-setup.mjs'] },
    application: { managedRoots: ['AGENTS.md'], boundaryHashes: {}, outsideTouched: [] }, analysis: { profile: 'web', confidence: 0.9 },
  };
  writeFileSync(join(root, '.agent-setup-manifest.json'), JSON.stringify(manifest, null, 2));
  return root;
}

test('the standalone validator accepts a healthy tree and rejects a broken one', async () => {
  const root = await generatedFixture();
  assert.equal(runValidator(root), 0);
  const { rmSync } = await import('node:fs');
  rmSync(join(root, '.agents/skills/verification'), { recursive: true });
  assert.equal(runValidator(root), 1);
});

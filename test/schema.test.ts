import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest, validateProfile } from '../src/schema.ts';

const manifest = {
  schemaVersion: 1, setupVersion: '0.1.0', generatedAt: '2026-01-01T00:00:00.000Z',
  profile: 'web', clients: { primary: 'opencode', optional: ['claude'] },
  target: { name: 'demo', commit: null },
  files: [{ path: 'AGENTS.md', kind: 'managed-block', blockId: 'repo-agent-setup', hash: 'sha256:00', template: 'agents-md' }],
  symlinks: [], skills: [], mcp: [],
  validators: { commands: ['node scripts/validate-agent-setup.mjs'] },
  application: { managedRoots: ['AGENTS.md'], boundaryHashes: {}, outsideTouched: [] },
  analysis: { profile: 'web', confidence: 0.9 },
};

test('accepts a minimal manifest', () => assert.equal(validateManifest(manifest).ok, true));
test('rejects a missing schemaVersion', () => {
  const r = validateManifest({ ...manifest, schemaVersion: undefined });
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.errors.join(), /schemaVersion/);
});
test('rejects an unknown profile', () => {
  const r = validateProfile({ profile: 'desktop' });
  assert.equal(r.ok, false);
});

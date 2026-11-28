import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProfiles, proposeProfile } from '../src/profiles/index.ts';
import { makeAnalysis } from './helpers/fixtures.ts';

test('all seven profiles load and agree with their filename id', async () => {
  const profiles = await loadProfiles();
  assert.deepEqual([...profiles.keys()].sort(), ['backend', 'custom', 'library', 'minimal', 'mobile', 'monorepo', 'web']);
  for (const [id, p] of profiles) assert.equal(p.id, id);
});

test('proposal uses detected evidence', async () => {
  const profiles = await loadProfiles();
  const base = makeAnalysis();
  const analysis = makeAnalysis({ stack: { ...base.stack, frameworks: [{ name: 'next', evidence: [] }] }, hasWorkspaces: false });
  assert.deepEqual(proposeProfile(analysis, profiles).profile, 'web');
});

test('empty and workspace repositories get their own profiles', async () => {
  const profiles = await loadProfiles();
  assert.equal(proposeProfile(makeAnalysis({ empty: true }), profiles).profile, 'minimal');
  assert.equal(proposeProfile(makeAnalysis({ hasWorkspaces: true }), profiles).profile, 'monorepo');
  assert.equal(proposeProfile(makeAnalysis(), profiles).profile, 'custom');
});

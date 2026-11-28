import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analysis/index.ts';
import { createFixture } from './helpers/fixtures.ts';
import { tempRepo } from './helpers/temp.ts';

test('reports documentation contradictions with both sides', async () => {
  const root = tempRepo();
  createFixture('contradictory', root);
  const a = await analyze(root);
  const ids = a.contradictions.map((c) => c.id);
  assert.ok(ids.includes('package-manager-mismatch'));
  assert.ok(ids.includes('missing-declared-script'));
  for (const c of a.contradictions) assert.ok(c.evidence.length >= 2, `${c.id} needs two sides`);
});

test('an existing agent setup is inventoried', async () => {
  const root = tempRepo();
  createFixture('existing', root);
  const a = await analyze(root);
  assert.equal(a.existing.agentsMd, true);
  assert.deepEqual(a.existing.skills, ['foo', 'bar']);
  assert.equal(a.existing.mcp.includes('docs'), true);
});

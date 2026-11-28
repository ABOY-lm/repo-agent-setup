import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkEvals, recordResults, scoreTrigger } from '../src/evals/index.ts';
import { readyInstalled } from './helpers/ready.ts';

async function writeResultFixture(root: string, result: { skill: string; caseId: string; outcome: string; evidence: string }): Promise<string> {
  const path = join(root, 'result.json');
  writeFileSync(path, JSON.stringify(result));
  return path;
}

test('missing pressure case for verification is reported', async () => {
  const root = await readyInstalled();
  const file = join(root, 'docs/agents/evals/verification.yaml');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/  - id: pressure-1[\s\S]*$/, ''));
  assert.ok((await checkEvals(root)).some((diagnostic) => diagnostic.id === 'eval-missing-pressure'));
});

test('a recorded behavioral result is stored and validates', async () => {
  const root = await readyInstalled();
  const file = await writeResultFixture(root, { skill: 'verification', caseId: 'application-1', outcome: 'pass', evidence: 'tests/x' });
  const result = await recordResults(root, file);
  assert.deepEqual(result.accepted, ['verification/application-1']);
  assert.ok(existsSync(join(root, '.agent-setup/evals/results/verification.json')));
});

test('results for unknown skills or cases are rejected', async () => {
  const root = await readyInstalled();
  const file = await writeResultFixture(root, { skill: 'nope', caseId: 'application-1', outcome: 'pass', evidence: 'x' });
  const result = await recordResults(root, file);
  assert.deepEqual(result.accepted, []);
  assert.equal(result.rejected.length, 1);
});

test('a pass without evidence is rejected', async () => {
  const root = await readyInstalled();
  const file = await writeResultFixture(root, { skill: 'verification', caseId: 'application-1', outcome: 'pass', evidence: '' });
  assert.deepEqual((await recordResults(root, file)).accepted, []);
});

test('keyword-stuffed descriptions score low', () => {
  assert.ok(scoreTrigger('Use when anything at all happens in any project', 'fix login redirect loop') < 0.25);
  assert.ok(scoreTrigger('Use when login redirects loop or auth session is stale in apps/web', 'fix login redirect loop') >= 0.25);
});

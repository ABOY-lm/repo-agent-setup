import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyze } from '../src/analysis/index.ts';
import { applicableQuestions, loadCatalog } from '../src/discovery/catalog.ts';
import { computeConfidence } from '../src/discovery/confidence.ts';
import { REQUIRED_FIRST_QUESTION, buildBrief } from '../src/discovery/brief.ts';
import { emptyState, recordAnswer, runDiscover } from '../src/discovery/state.ts';
import { createFixture } from './helpers/fixtures.ts';
import { tempRepo } from './helpers/temp.ts';

test('the first question is the client question, verbatim', async () => {
  const root = tempRepo();
  createFixture('next', root);
  const catalog = await loadCatalog();
  const brief = buildBrief(await analyze(root), emptyState(), catalog);
  assert.equal(catalog[0]?.prompt, REQUIRED_FIRST_QUESTION);
  assert.ok(brief.includes(REQUIRED_FIRST_QUESTION));
});

test('questions are filtered by profile and facts', async () => {
  const qs = applicableQuestions(await loadCatalog(), { profile: 'library', facts: { 'platforms.kind': 'library' } });
  assert.equal(qs.some((q) => q.id === 'M-01'), false);
  assert.equal(qs.some((q) => q.id === 'C-01'), true);
  assert.equal(qs.some((q) => q.id === 'X-01'), false);
});

test('a path answer must exist in the repository', async () => {
  const root = tempRepo();
  createFixture('next', root);
  const question = (await loadCatalog()).find((q) => q.value.type === 'path');
  assert.ok(question);
  const result = await recordAnswer(root, await analyze(root), question, 'src/does-not-exist', { rationale: 'x' });
  assert.match(result.rejected?.join() ?? '', /does not exist/);
});

test('confidence blocks until required questions are answered', async () => {
  const questions = await loadCatalog();
  const answer = { id: questions[0]!.id, value: 'opencode', kind: 'decision' as const, rationale: 'r', at: '2026-01-01T00:00:00.000Z' };
  const { overall, missing } = computeConfidence(questions, { ...emptyState(), answers: { [questions[0]!.id]: answer } });
  assert.ok(overall < 0.8 && missing.length > 0);
});

test('answer log is append-only', async () => {
  const root = tempRepo();
  createFixture('next', root);
  const questions = await loadCatalog();
  const analysis = await analyze(root);
  await recordAnswer(root, analysis, questions[0]!, 'opencode', { rationale: 'r' });
  await recordAnswer(root, analysis, questions[1]!, 'maintainers', { rationale: 'r' });
  assert.equal(readFileSync(join(root, '.agent-setup/interview.log.jsonl'), 'utf8').trim().split('\n').length, 2);
});

test('discovery writes the full working set', async () => {
  const root = tempRepo();
  createFixture('next', root);
  const state = await runDiscover(root, { json: true });
  for (const file of ['project-profile.yaml', 'facts.md', 'assumptions.md', 'decisions.md', 'open-questions.md', 'repository-analysis.md', 'discovery-brief.md']) {
    assert.ok(existsSync(join(root, '.agent-setup', file)), file);
  }
  assert.ok(state.openQuestions.length > 0);
});

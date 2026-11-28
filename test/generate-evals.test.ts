import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { generateEvalCase } from '../src/generate/evals.ts';
import { selectSkills as select } from '../src/generate/skills.ts';
import { readyFixture } from './helpers/ready.ts';

test('each skill gets an evaluation with trigger and application cases', async () => {
  const { profile, analysis, specs } = await readyFixture('next');
  for (const sel of select(profile, analysis, specs)) {
    const ev = parse(generateEvalCase(sel, profile).content);
    assert.equal(ev.skill, sel.id);
    assert.ok(ev.cases.some((c: { type: string }) => c.type === 'trigger'));
    assert.ok(ev.cases.some((c: { type: string }) => c.type === 'application'));
    if (['verification', 'security-review'].includes(sel.id)) assert.ok(ev.cases.some((c: { type: string }) => c.type === 'pressure'));
  }
});

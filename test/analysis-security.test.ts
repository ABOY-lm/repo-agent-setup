import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analysis/index.ts';
import { createFixture } from './helpers/fixtures.ts';
import { tempRepo } from './helpers/temp.ts';

test('sensitive fixture never leaks env values', async () => {
  const root = tempRepo();
  createFixture('sensitive', root);
  const a = await analyze(root);
  const json = JSON.stringify(a);
  assert.ok(!json.includes('sk-ant-REALVALUE'));
  assert.ok(a.security.sensitiveEnvKeys.includes('STRIPE_SECRET_KEY'));
});

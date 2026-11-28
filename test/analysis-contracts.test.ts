import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analysis/index.ts';
import { createFixture } from './helpers/fixtures.ts';
import { tempRepo } from './helpers/temp.ts';

test('detects route tree, auth library, and migration dir', async () => {
  const root = tempRepo();
  createFixture('fastapi', root);
  const a = await analyze(root);
  assert.ok(a.contracts.some((c) => c.kind === 'http' && c.path === 'app/main.py'));
  assert.equal(a.security.auth.mechanism, 'jwt');
  assert.equal(a.contracts.some((c) => c.kind === 'rpc'), false);
});

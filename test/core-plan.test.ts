import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyPlan } from '../src/core/plan.ts';
import { scanSecrets, redact } from '../src/core/secrets.ts';
import { sha256 } from '../src/core/hash.ts';
import { tempRepo } from './helpers/temp.ts';

test('dry-run writes nothing', async () => {
  const root = tempRepo();
  const res = await applyPlan(root, [{ kind: 'write', path: 'AGENTS.md', content: 'x' }], { dryRun: true });
  assert.deepEqual(res.written, ['AGENTS.md']);
  assert.equal(existsSync(join(root, 'AGENTS.md')), false);
});

test('binary target is refused, not decoded', async () => {
  const root = tempRepo();
  writeFileSync(join(root, 'AGENTS.md'), Buffer.from([0, 255, 1]));
  await assert.rejects(applyPlan(root, [{ kind: 'write', path: 'AGENTS.md', content: 'x' }]), /binary|utf-8/i);
});

test('secret findings redact the value', () => {
  const text = 'token=ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  assert.deepEqual(scanSecrets(text).map((f) => f.rule), ['github-token']);
  assert.ok(!redact(text).includes('ghp_'));
});

test('hashing is deterministic and digest-shaped', () => {
  assert.match(sha256('x'), /^[0-9a-f]{64}$/);
  assert.equal(sha256('x'), sha256('x'));
  assert.notEqual(sha256('x'), sha256('y'));
});

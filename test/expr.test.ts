import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../src/discovery/expr.ts';

test('evaluates comparisons, boolean operators and parentheses', () => {
  assert.equal(evaluate("profile == 'web'", { profile: 'web' }), true);
  assert.equal(evaluate("profile != 'web'", { profile: 'web' }), false);
  assert.equal(evaluate('a == 1 && b != 2', { a: 1, b: 3 }), true);
  assert.equal(evaluate("(a == 1 || a == 2) && b", { a: 2, b: true }), true);
});

test('evaluates in, exists, not exists and dotted paths', () => {
  assert.equal(evaluate("profile in ['web', 'mobile']", { profile: 'mobile' }), true);
  assert.equal(evaluate("profile not in ['web', 'mobile']", { profile: 'library' }), true);
  assert.equal(evaluate('exists platforms.kind', { platforms: { kind: 'web' } }), true);
  assert.equal(evaluate('not exists platforms.kind', { platforms: {} }), true);
  assert.equal(evaluate('exists security.auth.mechanism', { security: { auth: { mechanism: 'jwt' } } }), true);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main, COMMANDS } from '../src/cli.ts';
import { VERSION } from '../src/version.ts';

test('--version prints the version', async () => {
  let out = '';
  const code = await main(['--version'], { out: (s) => (out += s), err: () => {} });
  assert.equal(code, 0);
  assert.equal(out.trim(), VERSION);
});

test('--help lists every command', async () => {
  let out = '';
  await main(['--help'], { out: (s) => (out += s), err: () => {} });
  for (const c of COMMANDS) assert.match(out, new RegExp(`\\b${c}\\b`));
});

test('unknown command is a usage error', async () => {
  let err = '';
  const code = await main(['nope'], { out: () => {}, err: (s) => (err += s) });
  assert.equal(code, 2);
  assert.match(err, /unknown command/i);
});

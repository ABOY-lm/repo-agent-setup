import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();

test('examples reproduce their committed transcripts', () => {
  const result = spawnSync(process.execPath, ['scripts/examples.mjs', '--check'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
});

test('homarr reference copies no Homarr-specific content', () => {
  const text = readFileSync(join(root, 'examples/homarr-reference/README.md'), 'utf8');
  assert.doesNotMatch(text, /Mantine|@homarr|tRPC/);
});

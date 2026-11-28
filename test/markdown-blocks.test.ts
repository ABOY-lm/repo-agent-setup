import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasBlock, readBlock, removeBlock, upsertBlock } from '../src/core/markdown-blocks.ts';

test('upsert is idempotent and preserves surrounding text', () => {
  const before = '# Mine\n\nKeep me.\n';
  const once = upsertBlock(before, 'A').content;
  const twice = upsertBlock(once, 'A').content;
  assert.equal(once, twice);
  assert.ok(twice.startsWith('# Mine'));
  assert.ok(twice.includes('Keep me.'));
  assert.equal(readBlock(twice), 'A');
  assert.equal(removeBlock(twice).trim(), '# Mine\n\nKeep me.');
});

test('a marker inside a fenced code block is not our block', () => {
  const text = '```md\n<!-- BEGIN:repo-agent-setup -->\n```\n';
  assert.equal(hasBlock(text), false);
  assert.equal(readBlock(text), null);
  assert.equal(upsertBlock(text, 'A').content.includes('BEGIN:repo-agent-setup'), true);
});

test('CRLF files keep CRLF', () => {
  const out = upsertBlock('# A\r\n', 'B').content;
  assert.ok(out.includes('\r\n'));
  assert.ok(!/[^\r]\n/.test(out));
});

test('two real blocks are an error', () => {
  const one = upsertBlock('# A\n', 'x').content;
  const two = `${one}\n${upsertBlock('# B\n', 'y').content}`;
  assert.throws(() => readBlock(two), /multiple managed blocks/i);
});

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

test('.gitignore takes hash markers and migrates an html block in place', () => {
  const legacy = upsertBlock('node_modules/\ndist/\n', '.agent-setup/*').content;
  assert.match(legacy, /^<!-- BEGIN:repo-agent-setup -->$/m);
  const migrated = upsertBlock(legacy, '.agent-setup/*', '.gitignore').content;
  assert.match(migrated, /^# BEGIN:repo-agent-setup$/m);
  assert.match(migrated, /^# END:repo-agent-setup$/m);
  assert.doesNotMatch(migrated, /<!--/);
  assert.equal(migrated.match(/BEGIN:repo-agent-setup/g)?.length, 1);
  assert.equal(readBlock(migrated, '.gitignore'), '.agent-setup/*');
  assert.equal(upsertBlock(migrated, '.agent-setup/*', '.gitignore').content, migrated);
  assert.equal(removeBlock(migrated, '.gitignore').trim(), 'node_modules/\ndist/');
});

test('.gitignore uses hash markers and migrates legacy HTML markers', () => {
  const legacy = 'node_modules/\n<!-- BEGIN:repo-agent-setup -->\n.agent-setup/*\n<!-- END:repo-agent-setup -->\n';
  const migrated = upsertBlock(legacy, '.agent-setup/*', '.gitignore').content;
  assert.ok(migrated.startsWith('node_modules/'));
  assert.match(migrated, /^# BEGIN:repo-agent-setup$/m);
  assert.equal(readBlock(migrated, '.gitignore'), '.agent-setup/*');
  assert.equal(upsertBlock(migrated, '.agent-setup/*', '.gitignore').content, migrated);
});

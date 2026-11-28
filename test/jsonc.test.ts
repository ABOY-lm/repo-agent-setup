import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import { canonical, readOwnedKeys, setOwnedKeys } from '../src/core/jsonc.ts';
import { ensureSymlink, readLink, removeSymlink } from '../src/core/symlink.ts';
import { tempRepo } from './helpers/temp.ts';

test('comments and unrelated keys survive', () => {
  const src = `{
  // keep this
  "model": "x/y",
  "mcp": { "servers": { "other": { "type": "remote", "url": "https://e.x/mcp" } } },
}`;
  const out = setOwnedKeys(src, { 'mcp.servers.context7': { type: 'remote', url: 'https://mcp.context7.com/mcp' } }).content;
  assert.match(out, /\/\/ keep this/);
  assert.match(out, /"model": "x\/y"/);
  assert.equal(parseJsonc(out).mcp.servers.other.type, 'remote');
  assert.deepEqual(readOwnedKeys(out, ['mcp.servers.context7']), {
    'mcp.servers.context7': { type: 'remote', url: 'https://mcp.context7.com/mcp' },
  });
  assert.equal(setOwnedKeys(out, { 'mcp.servers.context7': { type: 'remote', url: 'https://mcp.context7.com/mcp' } }).changed, false);
  assert.equal(canonical({ a: 1, b: [2, 3] }), '{"a":1,"b":[2,3]}');
});

test('symlinks are created, read and removed only when they match', async () => {
  const root = tempRepo();
  const skills = join(root, 'skills');
  const link = join(root, 'link');
  mkdirSync(skills);
  writeFileSync(join(skills, 'SKILL.md'), 'x');
  assert.equal(await ensureSymlink(link, './skills'), 'symlink');
  assert.equal(await readLink(link), './skills');
  assert.equal(await removeSymlink(link, './other'), false);
  assert.equal(await removeSymlink(link, './skills'), true);
});

test('a copy fallback is used when a real directory blocks the link', async () => {
  const root = tempRepo();
  const source = join(root, 'source');
  const target = join(root, 'target');
  mkdirSync(source);
  mkdirSync(target);
  writeFileSync(join(source, 'SKILL.md'), 'x');
  assert.equal(await ensureSymlink(target, '../source', { fallbackCopyFrom: source }), 'copy');
  assert.equal(readFileSync(join(target, 'SKILL.md'), 'utf8'), 'x');
});

test('an existing symlink pointing elsewhere is reported, not replaced', async () => {
  const root = tempRepo();
  const link = join(root, 'link');
  symlinkSync('/tmp', link);
  assert.equal(await readLink(link), '/tmp');
  assert.equal(await removeSymlink(link, './skills'), false);
  assert.equal(readlinkSync(link), '/tmp');
});

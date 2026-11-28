import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { assertManagedPath, resolveManaged } from '../src/core/paths.ts';
import { OutsideManagedRootsError } from '../src/core/errors.ts';
import { tempRepo } from './helpers/temp.ts';

test('rejects traversal and absolute paths', () => {
  for (const p of ['../x', '/etc/passwd', '.agents/../../x', '.agents/skills/../../../x'])
    assert.throws(() => assertManagedPath('/repo', p), OutsideManagedRootsError);
});

test('rejects a symlinked directory that escapes the root', () => {
  const root = tempRepo();
  mkdirSync(join(root, '.agents'));
  symlinkSync('/tmp', join(root, '.agents', 'skills'));
  assert.throws(() => assertManagedPath(root, '.agents/skills/x/SKILL.md'), OutsideManagedRootsError);
});

test('accepts allowlisted paths only', () => {
  assertManagedPath('/repo', '.agents/skills/x/SKILL.md');
  assertManagedPath('/repo', 'docs/agents/setup.md');
  assertManagedPath('/repo', 'apps/web/AGENTS.md');
  assert.equal(resolveManaged('/repo', '.agents/skills/x/SKILL.md'), '/repo/.agents/skills/x/SKILL.md');
  assert.throws(() => assertManagedPath('/repo', 'src/index.ts'), OutsideManagedRootsError);
});

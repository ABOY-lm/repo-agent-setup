import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { validateProfile } from '../src/schema.ts';

test('the meta profile validates and has provenance for every material leaf', () => {
  const profile = parse(readFileSync('.agent-setup/project-profile.yaml', 'utf8'));
  const r = validateProfile(profile);
  assert.equal(r.ok, true);
  for (const key of ['profile', 'product.purpose', 'platforms.kind', 'development.commands.test', 'security.auth.mechanism']) {
    assert.ok(profile.provenance[key], `missing provenance for ${key}`);
  }
});

test('profile is tracked and working data is ignored', () => {
  const ignore = readFileSync('.gitignore', 'utf8');
  assert.match(ignore, /\.agent-setup\/\*/);
  assert.match(ignore, /!\.agent-setup\/project-profile\.yaml/);
});

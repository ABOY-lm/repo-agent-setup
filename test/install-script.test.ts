import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

test('install.sh downloads a pinned release and installs the CLI globally', () => {
  const script = readFileSync(join(root, 'install.sh'), 'utf8');
  assert.match(script, /^#!/);
  assert.match(script, /set -e/);
  assert.match(script, /VERSION:-/);
  assert.match(script, /releases\/latest/);
  assert.match(script, /REPO="ABOYrbx\/repo-agent-setup"/);
  assert.match(script, /codeload\.github\.com\/.*REPO/);
  assert.match(script, /npm install -g/);
  assert.match(script, /repo-agent-setup --version/);
  assert.match(script, /node/);
});

test('README documents the one-command curl install', () => {
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  assert.match(readme, /curl .*\/install\.sh.*\| sh/);
  assert.match(readme, /npm install -g .*repo-agent-setup/);
});

test('README prompts include design capture and design interview', () => {
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  assert.match(readme, /\/design-system/);
  assert.match(readme, /DESIGN\.md/);
  assert.match(readme, /colors.*contrast.*typography/s);
  assert.match(readme, /mockups/i);
});

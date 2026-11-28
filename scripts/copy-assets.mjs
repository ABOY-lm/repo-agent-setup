#!/usr/bin/env node
// Copies runtime data files next to compiled JS so dist/ is self-contained.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const targets = [
  ['src/discovery/catalog.yaml', 'dist/discovery/catalog.yaml'],
  ['src/generate/skills/base.md', 'dist/generate/skills/base.md'],
  ['src/generate/blocks', 'dist/generate/blocks'],
  ['src/templates', 'dist/templates'],
  ['src/templates/validate-agent-setup.mjs', 'templates/validate-agent-setup.mjs'],
];
for (const [from, to] of targets) {
  const dest = join(root, to);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(join(root, from), dest, { recursive: true });
}
console.log('assets copied into dist/');

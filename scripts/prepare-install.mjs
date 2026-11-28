#!/usr/bin/env node
// Runs on npm install. Build only when the compiled CLI is missing, so a
// GitHub install works even when npm runs prepare without devDependencies.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(join(root, 'dist/bin.js'))) process.exit(0);

const localTsc = join(root, 'node_modules/.bin/tsc');
const tsc = existsSync(localTsc) ? localTsc : 'npx';
const args = existsSync(localTsc)
  ? ['-p', 'tsconfig.build.json']
  : ['--yes', 'typescript@5.9.2', 'tsc', '-p', 'tsconfig.build.json'];
const build = spawnSync(tsc, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
if (build.status !== 0) process.exit(build.status ?? 1);
const copy = spawnSync(process.execPath, ['scripts/copy-assets.mjs'], { cwd: root, stdio: 'inherit' });
process.exit(copy.status ?? 1);

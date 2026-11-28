import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analysis/index.ts';
import { loadProfiles, proposeProfile } from '../src/profiles/index.ts';
import { createFixture } from './helpers/fixtures.ts';
import { tempRepo } from './helpers/temp.ts';

test('next fixture facts carry file evidence', async () => {
  const root = tempRepo();
  createFixture('next', root);
  const a = await analyze(root);
  assert.equal(a.stack.languages[0]?.name, 'typescript');
  assert.ok(a.stack.frameworks.some((f) => f.name === 'next'));
  assert.equal(a.commands.test, 'pnpm test');
  const evidence = a.facts.find((f) => f.key === 'development.commands.test')?.evidence ?? [];
  assert.ok(evidence.some((e) => e.path === 'package.json'));
});

test('expo fixture is detected as mobile with native coupling', async () => {
  const root = tempRepo();
  createFixture('expo', root);
  const a = await analyze(root);
  assert.equal(proposeProfile(a, await loadProfiles()).profile, 'mobile');
  assert.ok(a.layout.platformBoundaries.some((b) => b.kind === 'native-module'));
});

test('a pnpm workspace is a monorepo with package list', async () => {
  const root = tempRepo();
  createFixture('monorepo', root);
  const a = await analyze(root);
  assert.deepEqual(a.layout.workspaces?.map((w) => w.path).sort(), ['apps/web', 'packages/core']);
});

test('empty repository has no detected stack', async () => {
  const root = tempRepo();
  createFixture('empty', root);
  const a = await analyze(root);
  assert.equal(a.empty, true);
  assert.deepEqual(a.stack.frameworks, []);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { diagnose } from '../src/doctor/index.ts';

const root = process.cwd();

function pack(): { files: string[]; manifest: Record<string, unknown> } {
  if (!existsSync(join(root, 'dist/bin.js'))) {
    const build = spawnSync('npm', ['run', 'build'], { cwd: root, encoding: 'utf8' });
    assert.equal(build.status, 0, build.stderr);
  }
  const result = spawnSync('npm', ['pack', '--dry-run', '--json'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const jsonStart = result.stdout.indexOf('[\n');
  assert.ok(jsonStart >= 0, `no JSON in pack output: ${result.stdout.slice(0, 120)}`);
  const parsed = JSON.parse(result.stdout.slice(jsonStart)) as Array<{ files: Array<{ path: string }> }>;
  const files = (parsed[0]?.files ?? []).map((file) => file.path);
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
  return { files, manifest: pkg };
}

test('package exposes bin, templates, profiles and no postinstall', () => {
  const { files, manifest } = pack();
  for (const need of ['dist/bin.js', 'profiles/web.yaml', 'templates/validate-agent-setup.mjs', 'README.md', 'LICENSE']) {
    assert.ok(files.includes(need), `missing from tarball: ${need}`);
  }
  const scripts = (manifest.scripts ?? {}) as Record<string, string>;
  assert.equal(scripts.postinstall, undefined);
  assert.match((manifest.engines as { node: string }).node, />=22/);
});

test('repository passes its own doctor', async () => {
  const diagnostics = await diagnose(root, {});
  assert.deepEqual(diagnostics.filter((entry) => entry.severity === 'error'), []);
});

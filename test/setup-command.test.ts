import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import {
  renderSetupCommand,
  runSetupCommand,
  setupCommandPath,
} from '../src/setup-command.ts';

function capture() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    io: { out: (message: string) => out.push(message), err: (message: string) => err.push(message) },
    out: () => out.join('\n'),
    err: () => err.join('\n'),
  };
}

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'setup-command-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function readmePrompt(heading: string): string {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const start = readme.indexOf(`### ${heading}`);
  assert.ok(start >= 0, `README has no "### ${heading}"`);
  const fenceStart = readme.indexOf('```text\n', start);
  assert.ok(fenceStart >= 0, `README has no text block after "### ${heading}"`);
  const bodyStart = fenceStart + '```text\n'.length;
  const fenceEnd = readme.indexOf('\n```', bodyStart);
  assert.ok(fenceEnd >= 0, `README block after "### ${heading}" is not closed`);
  return readme.slice(bodyStart, fenceEnd).trimEnd();
}

function shippedPrompt(name: string): string {
  return readFileSync(new URL(`../src/templates/prompts/${name}.md`, import.meta.url), 'utf8').trimEnd();
}

test('README prompt blocks match the shipped prompts', () => {
  assert.equal(shippedPrompt('new-project'), readmePrompt('New project'));
  assert.equal(shippedPrompt('existing-project'), readmePrompt('Existing project'));
});

test('rendered command embeds both prompts and every mode', () => {
  const rendered = renderSetupCommand();
  const adapted = (text: string) => text.replaceAll('npx repo-agent-setup', 'repo-agent-setup');

  assert.ok(rendered.includes(adapted(readmePrompt('New project'))));
  assert.ok(rendered.includes(adapted(readmePrompt('Existing project'))));
  assert.ok(!rendered.includes('{{'), 'template placeholders must be replaced');
  assert.ok(!rendered.includes('npx repo-agent-setup'), 'npx must not survive in a generated command');
  assert.match(rendered, /^---\ndescription: "Run repo-agent-setup/);
  assert.match(rendered, /^agent: build$/m);
  assert.match(rendered, /^subagent: false$/m);
  assert.match(rendered, /repo-agent-setup setup-command --check --quiet/);
  for (const mode of ['new', 'exist', 'update', 'status']) {
    assert.ok(rendered.includes(`\`${mode}\``), `mode ${mode} is missing`);
  }
});

test('writes the command, accepts it as current, detects drift and repairs it', (t) => {
  const out = join(tempDir(t), 'nested', 'commands', 'setup.md');

  const first = capture();
  assert.equal(runSetupCommand(['--out', out], first.io), 0);
  assert.match(first.out(), /^wrote /);
  assert.equal(readFileSync(out, 'utf8'), renderSetupCommand());

  const current = capture();
  assert.equal(runSetupCommand(['--out', out, '--check', '--quiet'], current.io), 0);
  assert.equal(current.out(), '');
  assert.equal(current.err(), '');

  writeFileSync(out, `${readFileSync(out, 'utf8')}\nedited\n`);
  const drift = capture();
  assert.equal(runSetupCommand(['--out', out, '--check', '--quiet'], drift.io), 1);
  assert.match(drift.err(), /^outdated: /);

  const repair = capture();
  assert.equal(runSetupCommand(['--out', out], repair.io), 0);
  assert.equal(readFileSync(out, 'utf8'), renderSetupCommand());
});

test('reports a missing command and can print without writing', (t) => {
  const out = join(tempDir(t), 'commands', 'setup.md');

  const missing = capture();
  assert.equal(runSetupCommand(['--out', out, '--check', '--quiet'], missing.io), 1);
  assert.match(missing.err(), /^missing: /);

  const printed = capture();
  assert.equal(runSetupCommand(['--out', out, '--print'], printed.io), 0);
  assert.equal(printed.out(), renderSetupCommand());
  assert.throws(() => readFileSync(out, 'utf8'));
});

test('defaults to the global OpenCode command directory', () => {
  assert.equal(
    setupCommandPath({ XDG_CONFIG_HOME: '/tmp/xdg' }),
    '/tmp/xdg/opencode/commands/setup.md',
  );
  assert.match(setupCommandPath({}), /\/\.config\/opencode\/commands\/setup\.md$/);
});

test('rejects unknown flags and missing --out values', () => {
  const unknown = capture();
  assert.equal(runSetupCommand(['--bogus'], unknown.io), 2);
  assert.match(unknown.err(), /unknown flag/);

  const empty = capture();
  assert.equal(runSetupCommand(['--out'], empty.io), 2);
  assert.match(empty.err(), /needs a path/);

  const help = capture();
  assert.equal(runSetupCommand(['--help'], help.io), 0);
  assert.match(help.out(), /^Usage: repo-agent-setup setup-command/);
});

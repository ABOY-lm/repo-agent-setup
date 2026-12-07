import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateAdapter } from '../src/generate/adapters/index.ts';
import { profileFor } from './helpers/ready.ts';

const ctx = { profile: profileFor('web'), skills: ['codebase-context', 'verification'], clients: ['claude', 'codex', 'cursor'] };

test('opencode adapter emits schema and commands', () => {
  const artifacts = generateAdapter('opencode', ctx);
  assert.ok(artifacts.some((a) => a.path === 'opencode.jsonc' && a.content.includes('$schema')));
  assert.ok(artifacts.some((a) => a.path === '.opencode/agents/reviewer.md'));
});

test('opencode.jsonc is strict JSON with mcp.servers and no trailing comma', () => {
  const artifacts = generateAdapter('opencode', ctx);
  const config = artifacts.find((a) => a.path === 'opencode.jsonc')!;
  assert.deepEqual(JSON.parse(config.content), { $schema: 'https://opencode.ai/config.json', mcp: { servers: {} } });
  const withMcp = generateAdapter('opencode', { ...ctx, mcp: [{ name: 'docs', type: 'remote', url: 'https://e.x/mcp' }] });
  const parsed = JSON.parse(withMcp.find((a) => a.path === 'opencode.jsonc')!.content);
  assert.deepEqual(parsed.mcp.servers, { docs: { type: 'remote', url: 'https://e.x/mcp' } });
});

test('claude adapter links each skill and keeps existing dirs', () => {
  const artifacts = generateAdapter('claude', ctx);
  assert.deepEqual(artifacts.map((a) => a.path), [
    '.claude/skills/codebase-context',
    '.claude/skills/verification',
    'CLAUDE.md',
    '.claude/agents/reviewer.md',
  ]);
  const link = artifacts.find((a) => a.path === '.claude/skills/verification');
  assert.equal(link?.content, '../../.agents/skills/verification');
  assert.match(artifacts.find((a) => a.path === 'CLAUDE.md')!.content, /@AGENTS\.md/);
});

test('codex and cursor adapters only generate their own files', () => {
  const codex = generateAdapter('codex', ctx);
  assert.deepEqual(codex.map((a) => a.path), ['docs/agents/codex.md']);
  const cursor = generateAdapter('cursor', ctx);
  assert.deepEqual(cursor.map((a) => a.path), ['.cursor/rules/repo-agent-setup.mdc']);
  assert.match(cursor[0]!.content, /alwaysApply: false/);
});

test('opencode config is valid JSON with an mcp.servers record', () => {
  const artifacts = generateAdapter('opencode', { ...ctx, mcp: [] });
  const config = artifacts.find((a) => a.path === 'opencode.jsonc')!;
  const parsed = JSON.parse(config.content) as { mcp?: { servers?: Record<string, unknown> } };
  assert.deepEqual(parsed.mcp?.servers, {});
});

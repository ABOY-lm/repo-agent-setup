import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateReviewer } from '../src/generate/reviewer.ts';
import { generateCommands } from '../src/generate/commands.ts';
import { generateMcp, generateMcpFallback } from '../src/generate/mcp.ts';
import { profileFor } from './helpers/ready.ts';
import { parseFrontmatter, parseJsonc } from './helpers/parse.ts';

test('opencode reviewer is read-only', () => {
  const artifact = generateReviewer('opencode', profileFor('web'));
  assert.ok(artifact);
  const frontmatter = parseFrontmatter(artifact.content);
  assert.equal(frontmatter.mode, 'subagent');
  assert.deepEqual(frontmatter.permissions, [
    { action: 'edit', resource: '*', effect: 'deny' },
    { action: 'shell', resource: '*', effect: 'deny' },
  ]);
});

test('claude reviewer only gets read tools', () => {
  const artifact = generateReviewer('claude', profileFor('web'));
  assert.ok(artifact);
  const frontmatter = parseFrontmatter(artifact.content);
  assert.equal(frontmatter.tools, 'Read, Grep, Glob');
  assert.equal(frontmatter.name, 'reviewer');
});

test('commands reference skills instead of restating rules', () => {
  const commands = generateCommands(['plan-feature', 'verify-change', 'review-change', 'update-agent-setup'], profileFor('web'));
  assert.deepEqual(commands.map((c) => c.path).sort(), [
    '.opencode/commands/plan-feature.md',
    '.opencode/commands/review-change.md',
    '.opencode/commands/update-agent-setup.md',
    '.opencode/commands/verify-change.md',
  ]);
  for (const command of commands) {
    const body = command.content.split('---').slice(2).join('---');
    assert.match(body, /codebase-context|verification|reviewer/);
  }
});

test('opencode MCP config is keyless and correctly shaped', () => {
  const artifact = generateMcp(profileFor('web'), [{ name: 'context7', type: 'remote', url: 'https://mcp.context7.com/mcp' }]);
  const config = parseJsonc(artifact.content);
  assert.equal(config.mcp.servers.context7.type, 'remote');
  assert.equal(config.mcp.servers.context7.oauth, undefined);
  assert.doesNotMatch(artifact.content, /apiKey|token/i);
  assert.match(generateMcpFallback([{ name: 'context7', type: 'remote', url: 'https://mcp.context7.com/mcp' }]), /sign in|Markdown|docs/i);
});

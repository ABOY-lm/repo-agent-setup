import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateAgentsMd } from '../src/generate/agents-md.ts';
import { generateDocs, generateNestedInstructions } from '../src/generate/docs.ts';
import { profileFor, readyFixture, webAnalysis } from './helpers/ready.ts';

test('AGENTS.md is concise, sectioned, and cites real paths', async () => {
  const { profile, analysis } = await readyFixture('next');
  const md = generateAgentsMd(profile, analysis);
  assert.ok(md.split('\n').length <= 120);
  for (const heading of ['Purpose', 'Source of truth', 'Repository map', 'Boundaries', 'Commands', 'Security', 'Verification']) {
    assert.match(md, new RegExp(`^## ${heading}`, 'm'));
  }
  assert.match(md, /apps\/web/);
  assert.doesNotMatch(md, /\{\{|\}\}/);
});

test('docs artifacts explain verification and ownership', async () => {
  const { profile, analysis } = await readyFixture('next');
  const docs = generateDocs(profile, analysis);
  assert.deepEqual(docs.map((d) => d.path).sort(), ['docs/agents/architecture.md', 'docs/agents/setup.md', 'docs/agents/verification.md']);
  assert.match(docs.find((d) => d.path.endsWith('verification.md'))!.content, /pnpm test/);
});

test('setup.md leaves no empty sections and keeps the MCP fallback inside its section', async () => {
  const { profile, analysis } = await readyFixture('next');
  const setup = generateDocs(profile, analysis, 'No MCP servers are configured. Use the Markdown docs in this repository.').find((d) => d.path.endsWith('setup.md'))!.content;
  assert.doesNotMatch(setup, /^- client adapters for\s*$/m);
  assert.match(setup, /## MCP servers\n\nNo MCP servers are configured\./);
  assert.doesNotMatch(setup, /\n\n\n/);
});

test('nested instructions exist only for owned workspace areas and stay short', async () => {
  const { profile, analysis } = await readyFixture('monorepo');
  const nested = generateNestedInstructions(profile, analysis);
  assert.ok(nested.length >= 1);
  for (const n of nested) {
    assert.match(n.path, /^apps\/[^/]+\/AGENTS\.md$/);
    assert.ok(n.content.split('\n').length <= 40);
  }
  assert.equal(generateNestedInstructions(profileFor('web'), webAnalysis()).length, 0);
});

test('setup doc has no empty sections and keeps the MCP summary in its section', async () => {
  const { profile, analysis } = await readyFixture('next');
  const setup = generateDocs(profile, analysis, 'No MCP servers are configured.').find((d) => d.path.endsWith('setup.md'))!.content;
  assert.doesNotMatch(setup, /^- client adapters for\s*$/m);
  assert.match(setup, /## MCP servers\n\nNo MCP servers are configured\./);
});

test('setup docs never leave empty sections', async () => {
  const { profile, analysis } = await readyFixture('next');
  const setup = generateDocs(profile, analysis, 'No MCP servers are configured.').find((d) => d.path.endsWith('setup.md'))!.content;
  assert.doesNotMatch(setup, /^- client adapters for\s*$/m);
  assert.match(setup, /## MCP servers\n\nNo MCP servers are configured\./);
  assert.doesNotMatch(setup, /\n\n\n/);
});

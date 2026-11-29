import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateAdapter } from '../src/generate/adapters/index.ts';
import { generateAgentsMd } from '../src/generate/agents-md.ts';
import { generateSkill, selectSkills } from '../src/generate/skills.ts';
import { profileFor } from './helpers/ready.ts';
import { readyFixture } from './helpers/ready.ts';

const CORE = ['codebase-context', 'verification', 'grill-plan', 'test-driven-development', 'handoff', 'superpowers-flow', 'design-system'];

test('every project gets the six core quality skills', async () => {
  for (const name of ['next', 'expo', 'fastapi'] as const) {
    const { profile, analysis, specs } = await readyFixture(name);
    const ids = selectSkills(profile, analysis, specs).map((s) => s.id);
    for (const id of CORE) assert.ok(ids.includes(id), `${name}: missing ${id}`);
  }
});

test('core skills carry their specific workflow', async () => {
  const { profile, analysis } = await readyFixture('next');
  const expectations: Record<string, RegExp> = {
    'grill-plan': /one question at a time/i,
    'test-driven-development': /failing test first/i,
    handoff: /handoff document/i,
    'superpowers-flow': /reviewer.+agent/i,
    'design-system': /one question at a time/i,
  };
  for (const [id, expected] of Object.entries(expectations)) {
    const [skill] = generateSkill(id, profile, analysis, { id, source: 'builtin', reason: 'core' });
    assert.ok(skill, `${id}: no artifact`);
    assert.match(skill.content, /^---\nname: [a-z0-9-]+\ndescription: Use when .+\n---\n/);
    assert.match(skill.content, expected, `${id}: wrong workflow`);
    assert.ok(skill.content.includes('references/checklist.md'), `${id}: missing checklist`);
  }
});

test('AGENTS.md has the Karpathy working rules', async () => {
  const { profile, analysis } = await readyFixture('next');
  const text = generateAgentsMd(profile, analysis);
  assert.match(text, /## Working rules/);
  assert.match(text, /surface assumptions/i);
  assert.match(text, /smallest change/i);
  assert.match(text, /only what was asked/i);
  assert.match(text, /success criteria/i);
  for (const id of CORE) assert.ok(text.includes(`\`${id}\``), `AGENTS.md missing skill ${id}`);
});

test('skills keep asking questions after a plan instead of stopping', async () => {
  const { profile, analysis } = await readyFixture('next');
  for (const id of ['grill-plan', 'design-system', 'superpowers-flow']) {
    const [skill] = generateSkill(id, profile, analysis, { id, source: 'builtin', reason: 'core' });
    const body = skill?.content ?? '';
    assert.match(body, /ask (me |the user )?one question at a time/i, `${id}: no follow-up question`);
    assert.match(body, /do not (end|stop) the turn/i, `${id}: may stop and wait`);
  }
  const agents = generateAgentsMd(profile, analysis);
  assert.match(agents, /ask the next question yourself/i);
});

test('design checklist reference covers every design section', async () => {
  const { profile, analysis } = await readyFixture('next');
  const artifacts = generateSkill('design-system', profile, analysis, { id: 'design-system', source: 'builtin', reason: 'core' });
  const ref = artifacts.find((a) => a.path === '.agents/skills/design-system/references/design-checklist.md');
  assert.ok(ref, 'design-checklist.md missing');
  for (const heading of ['Tokens', 'Contrast', 'Typography', 'Spacing', 'Motion', 'Components', 'States', 'Responsive', 'Accessibility', 'Decisions', 'Open Questions']) {
    assert.match(ref.content, new RegExp(`^## ${heading}`, 'm'), `missing ${heading}`);
  }
  assert.match(ref.content, /WCAG/);
});

test('design-system checks for an existing DESIGN.md before writing', async () => {
  const { profile, analysis } = await readyFixture('next');
  const [skill] = generateSkill('design-system', profile, analysis, { id: 'design-system', source: 'builtin', reason: 'core' });
  const body = skill?.content ?? '';
  const preserve = body.search(/already exists[^\n]*source of truth/i);
  const write = body.search(/(update or create|write)[^\n]*DESIGN\.md/i);
  assert.ok(preserve >= 0, 'no preserve-existing instruction');
  assert.ok(write >= 0, 'no write instruction');
  assert.ok(preserve < write, 'preserve instruction must come before the write');
});

test('design-system skill has both modes and mockup guidance', async () => {
  const { profile, analysis } = await readyFixture('next');
  const [skill] = generateSkill('design-system', profile, analysis, { id: 'design-system', source: 'builtin', reason: 'core' });
  const body = skill?.content ?? '';
  assert.match(body, /existing project/i);
  assert.match(body, /new project/i);
  assert.match(body, /mockups/i);
  assert.match(body, /DESIGN\.md/i);
  assert.match(body, /WCAG/i);
});

test('grill-plan, handoff and design-system commands are generated', async () => {
  const artifacts = generateAdapter('opencode', {
    profile: profileFor('web'), skills: [], clients: ['opencode'],
  });
  const paths = artifacts.map((a) => a.path);
  assert.ok(paths.includes('.opencode/commands/grill-plan.md'));
  assert.ok(paths.includes('.opencode/commands/handoff.md'));
  const design = artifacts.find((a) => a.path === '.opencode/commands/design-system.md');
  assert.ok(design, 'design-system command missing');
  assert.match(design.content, /design-system/i);
  assert.match(design.content, /DESIGN\.md/i);
  const grill = artifacts.find((a) => a.path === '.opencode/commands/grill-plan.md');
  assert.match(grill?.content ?? '', /one question at a time/i);
  assert.match(grill?.content ?? '', /read the codebase/i);
  const handoff = artifacts.find((a) => a.path === '.opencode/commands/handoff.md');
  assert.match(handoff?.content ?? '', /handoff/i);
});

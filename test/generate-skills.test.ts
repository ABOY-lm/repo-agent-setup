import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { generateSkill, selectSkills } from '../src/generate/skills.ts';
import { readyFixture } from './helpers/ready.ts';
import { referencedPaths } from './helpers/skill.ts';

test('every project gets the two mandatory skills, web adds domain skills', async () => {
  const { profile, analysis, specs } = await readyFixture('next');
  const ids = selectSkills(profile, analysis, specs).map((s) => s.id);
  assert.deepEqual(ids.slice(0, 2), ['codebase-context', 'verification']);
  assert.ok(ids.includes('ui-system') && ids.includes('api-contracts'));
});

test('skill frontmatter and body follow the contract', async () => {
  const { profile, analysis, specs } = await readyFixture('next');
  for (const sel of selectSkills(profile, analysis, specs)) {
    const [skill] = generateSkill(sel.id, profile, analysis, sel);
    assert.ok(skill, `${sel.id} produced no artifact`);
    const text = skill.content;
    assert.match(text, /^---\nname: [a-z0-9-]+\ndescription: Use when .+\n---\n/);
    assert.ok((text.split('\n')[2] ?? '').length <= 520);
    for (const heading of ['Core Principle', 'When to Use', 'When Not to Use', 'Workflow', 'Quick Reference', 'Common Mistakes', 'Stop Conditions']) {
      assert.match(text, new RegExp(`^## ${heading}`, 'm'), `${sel.id} missing ${heading}`);
    }
    assert.doesNotMatch(text, /Homarr|Mantine|tRPC/);
  }
});

test('every skill path and reference exists in the profile or on disk', async () => {
  const { profile, analysis, specs, root } = await readyFixture('next');
  for (const sel of selectSkills(profile, analysis, specs)) {
    for (const art of generateSkill(sel.id, profile, analysis, sel)) {
      for (const path of referencedPaths(art.content)) {
        assert.ok(path.startsWith('references/') || existsSync(join(root, path)), `${sel.id}: ${path}`);
      }
    }
  }
});

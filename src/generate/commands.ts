import type { Artifact, ProjectProfile } from '../types.ts';

const TEXTS: Record<string, { frontmatter: string[]; body: string }> = {
  'plan-feature': {
    frontmatter: ['description: Plan a feature using project rules', 'agent: plan'],
    body: 'Plan $ARGUMENTS. Load the `codebase-context` skill, identify the owning area, and write a short plan before changing files.',
  },
  'verify-change': {
    frontmatter: ['description: Verify the current change'],
    body: 'Verify $ARGUMENTS with the `verification` skill. Run only focused checks, read the output, and state what was not verified.',
  },
  'review-change': {
    frontmatter: ['description: Review the current diff', 'agent: general'],
    body: 'Review the diff below with the read-only `reviewer` agent. Report findings in severity order with file:line references.\n\n!`git diff --stat && git diff`',
  },
  'update-agent-setup': {
    frontmatter: ['description: Update the agent setup'],
    body: 'Run `repo-agent-setup update . --dry-run`, then `repo-agent-setup doctor .`. Use the `verification` skill to check the result before applying updates.',
  },
  'grill-plan': {
    frontmatter: ['description: Stress-test a plan before code', 'agent: plan'],
    body: 'Use the `grill-plan` skill on $ARGUMENTS. Ask one question at a time, read the codebase instead of asking what it already answers, and show a corrected plan before any file changes.',
  },
  handoff: {
    frontmatter: ['description: Write a handoff for a fresh session'],
    body: 'Use the `handoff` skill. Write a compact document with purpose, decisions, open questions, suggested skills and artifact pointers for $ARGUMENTS.',
  },
  'design-system': {
    frontmatter: ['description: Capture or design the UI system', 'agent: plan'],
    body: 'Use the `design-system` skill on $ARGUMENTS. In an existing project, read theme and components and document evidence in docs/agents/DESIGN.md. For a new project, ask one question at a time about colors, contrast, typography, spacing, motion and features, show mockups, get approval, then write docs/agents/DESIGN.md.',
  },
};

export function generateCommands(selected: string[], _profile: ProjectProfile): Artifact[] {
  return selected.filter((name) => TEXTS[name]).map((name) => {
    const spec = TEXTS[name] as { frontmatter: string[]; body: string };
    return {
      path: `.opencode/commands/${name}.md`,
      kind: 'file' as const,
      content: `---\n${spec.frontmatter.join('\n')}\n---\n\n${spec.body}\n`,
    };
  });
}

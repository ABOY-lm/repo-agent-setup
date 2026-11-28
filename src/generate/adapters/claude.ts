import type { Artifact } from '../../types.ts';
import { generateReviewer } from '../reviewer.ts';
import type { AdapterContext } from './opencode.ts';

export function generateClaudeAdapter(ctx: AdapterContext): Artifact[] {
  return [
    ...ctx.skills.map((id) => ({
      path: `.claude/skills/${id}`,
      kind: 'symlink' as const,
      content: `../../../.agents/skills/${id}`,
    })),
    {
      path: 'CLAUDE.md',
      kind: 'managed-block' as const,
      content: 'Read @AGENTS.md for project rules. Skills are linked from `.agents/skills/`.',
    },
    { path: '.claude/agents/reviewer.md', kind: 'file' as const, content: generateReviewer('claude', ctx.profile)?.content ?? '' },
  ];
}

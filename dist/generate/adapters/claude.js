import { generateReviewer } from "../reviewer.js";
export function generateClaudeAdapter(ctx) {
    return [
        ...ctx.skills.map((id) => ({
            path: `.claude/skills/${id}`,
            kind: 'symlink',
            content: `../../.agents/skills/${id}`,
        })),
        {
            path: 'CLAUDE.md',
            kind: 'managed-block',
            content: 'Read @AGENTS.md for project rules. Skills are linked from `.agents/skills/`.',
        },
        { path: '.claude/agents/reviewer.md', kind: 'file', content: generateReviewer('claude', ctx.profile)?.content ?? '' },
    ];
}

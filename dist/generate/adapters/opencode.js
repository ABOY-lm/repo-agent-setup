import { generateCommands } from "../commands.js";
import { generateReviewer } from "../reviewer.js";
export function generateOpencodeAdapter(ctx) {
    const config = [
        '{',
        '  "$schema": "https://opencode.ai/config.json",',
        '  "instructions": ["AGENTS.md"],',
        '}',
    ].join('\n');
    const artifacts = [
        { path: 'opencode.jsonc', kind: 'jsonc-key', content: config },
        { path: '.opencode/agents/reviewer.md', kind: 'file', content: generateReviewer('opencode', ctx.profile)?.content ?? '' },
        ...generateCommands(ctx.commands ?? ['plan-feature', 'verify-change', 'review-change', 'update-agent-setup'], ctx.profile),
    ];
    return artifacts;
}

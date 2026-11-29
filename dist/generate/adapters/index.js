import { generateReviewer } from "../reviewer.js";
import { generateCommands } from "../commands.js";
import { generateMcp } from "../mcp.js";
export function generateAdapter(client, context) {
    if (client === 'opencode') {
        const config = generateMcp(context.profile, context.mcp ?? []);
        const commands = generateCommands(['plan-feature', 'grill-plan', 'verify-change', 'review-change', 'handoff', 'design-system', 'update-agent-setup'], context.profile);
        const reviewer = generateReviewer('opencode', context.profile);
        return [config, ...(reviewer ? [reviewer] : []), ...commands];
    }
    if (client === 'claude') {
        const links = context.skills.map((id) => ({
            path: `.claude/skills/${id}`,
            kind: 'symlink',
            content: '../../.agents/skills/' + id,
        }));
        const claudeMd = {
            path: 'CLAUDE.md',
            kind: 'managed-block',
            content: 'This repository uses the same rules as `@AGENTS.md`. Read it before working in this project.',
        };
        const reviewer = generateReviewer('claude', context.profile);
        return [...links, claudeMd, ...(reviewer ? [reviewer] : [])];
    }
    if (client === 'codex') {
        return [{ path: 'docs/agents/codex.md', kind: 'file', content: '# Codex\n\nCodex reads `AGENTS.md` natively. MCP servers require explicit global configuration; ask the maintainer.\n' }];
    }
    return [{
            path: '.cursor/rules/repo-agent-setup.mdc',
            kind: 'file',
            content: '---\ndescription: Repository agent rules pointer\nalwaysApply: false\n---\n\nRead `AGENTS.md` and the relevant skill in `.agents/skills/` before editing.\n',
        }];
}

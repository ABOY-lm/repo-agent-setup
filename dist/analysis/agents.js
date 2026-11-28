import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
function dirsOf(root, rel) {
    const abs = join(root, rel);
    if (!existsSync(abs))
        return [];
    return readdirSync(abs, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
}
function filesOf(root, rel) {
    const abs = join(root, rel);
    if (!existsSync(abs))
        return [];
    return readdirSync(abs, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => e.name.replace(/\.md$/, ''));
}
export async function analyzeAgents(root) {
    const result = {
        agentsMd: existsSync(join(root, 'AGENTS.md')),
        claudeMd: existsSync(join(root, 'CLAUDE.md')),
        skills: [...dirsOf(root, '.agents/skills'), ...dirsOf(root, '.claude/skills')],
        commands: filesOf(root, '.opencode/commands'),
        agents: filesOf(root, '.opencode/agents'),
        mcp: [],
        superpowers: false,
    };
    const opencode = join(root, 'opencode.jsonc');
    if (existsSync(opencode)) {
        const config = parseJsonc(readConfig(opencode));
        result.mcp = Object.keys(config.mcp?.servers ?? {});
    }
    result.superpowers = result.skills.some((s) => ['brainstorming', 'test-driven-development', 'systematic-debugging'].includes(s))
        || existsSync(join(root, '.agents/plugins'));
    return result;
}
function readConfig(path) {
    return readFileSync(path, 'utf8');
}

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { render } from "../core/render.js";
import { varsFor } from "./agents-md.js";
import { generateMcpFallback } from "./mcp.js";
function template(name) {
    return readFileSync(fileURLToPath(new URL(`./blocks/${name}.md`, import.meta.url)), 'utf8');
}
export function generateDocs(profile, analysis, mcpSummary = generateMcpFallback([])) {
    const vars = varsFor(profile, analysis);
    return [
        { path: 'docs/agents/architecture.md', kind: 'file', content: render(template('docs-architecture'), vars) },
        { path: 'docs/agents/verification.md', kind: 'file', content: render(template('docs-verification'), vars) },
        { path: 'docs/agents/setup.md', kind: 'file', content: render(template('docs-setup'), { ...vars, mcpSummary }) },
    ];
}
export function generateNestedInstructions(profile, analysis) {
    const workspaces = analysis.layout.workspaces ?? [];
    const areas = profile.architecture?.areas ?? [];
    const vars = varsFor(profile, analysis);
    const out = [];
    for (const workspace of workspaces) {
        if (!/^apps\/[^/]+$/.test(workspace.path))
            continue;
        const area = areas.find((a) => a.path === workspace.path);
        if (!area?.owner)
            continue;
        const content = render(template('agents-md-nested'), {
            ...vars,
            purpose: area.purpose,
            owner: area.owner,
            boundaries: profile.architecture?.dependencyRules ?? [],
        });
        if (content.split('\n').length > 40)
            continue;
        out.push({ path: `${workspace.path}/AGENTS.md`, kind: 'managed-block', content });
    }
    return out;
}

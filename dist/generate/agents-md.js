import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TooLongError } from "../core/errors.js";
import { render } from "../core/render.js";
const TEMPLATE = fileURLToPath(new URL('./blocks/agents-md.md', import.meta.url));
export function varsFor(profile, analysis) {
    const commands = profile.development?.commands ?? analysis.commands;
    const safe = new Set(['test', 'testFocused', 'lint', 'typecheck', 'build', 'install', 'dev']);
    const areas = profile.architecture?.areas?.length
        ? profile.architecture.areas
        : analysis.layout.directories.map((d) => ({ path: d.path, owner: d.path, purpose: `${d.path} implementation`, boundary: '' }));
    return {
        purpose: profile.product?.purpose ?? `Repository ${analysis.target.name}.`,
        mapRows: areas.map((area) => `\`${area.path}\` — owner: ${area.owner}; ${area.purpose}${area.boundary ? `; boundary: ${area.boundary}` : ''}`),
        boundaries: profile.architecture?.dependencyRules ?? [],
        commands: Object.entries(commands).map(([name, command]) => `- \`${command}\` — ${name} (${safe.has(name) ? 'safe for agents' : 'ask first'})`),
        security: [
            `Auth: ${profile.security?.auth?.mechanism ?? 'none'}${profile.security?.auth?.provider ? ` via ${profile.security.auth.provider}` : ''}`,
            `Sensitive data: ${(profile.security?.sensitiveData ?? []).join(', ') || 'none'}`,
            `Destructive actions require explicit approval: ${(profile.security?.destructiveActions ?? []).join(', ') || 'none'}`,
        ],
        contribution: profile.development?.contribution?.workflow ?? 'Feature branch, tests first, review before merge.',
        verification: `Run \`${commands.test ?? 'the focused test command'}\`, read the output, then run \`repo-agent-setup doctor .\`. Follow the \`verification\` skill.`,
        contradictions: analysis.contradictions.slice(0, 3).map((c) => `${c.id}: ${c.statement}`),
        skills: [
            '`codebase-context` — architecture, package boundaries and pitfalls',
            '`verification` — canonical checks, CI parity and evidence rules',
            '`grill-plan` — stress-test assumptions before code',
            '`test-driven-development` — failing test before implementation',
            '`handoff` — carry intent and decisions to a fresh session',
            '`superpowers-flow` — local brainstorm → plan → TDD → review',
            '`design-system` — capture or design the UI system in DESIGN.md',
            ...(profile.agents?.desiredSkills ?? []).map((skill) => `\`${String(skill)}\` — project-requested skill`),
        ],
        contracts: (profile.architecture?.contracts ?? []).map((c) => `\`${c.path}\` (${c.kind}): ${c.name}`),
        ciChecks: profile.development?.ci?.checks ?? Object.keys(commands),
        evidence: profile.development?.evidence ?? ['test output'],
        setupVersion: profile.setupVersion ?? '0.1.0',
        profile: profile.profile ?? 'custom',
        client: profile.clients?.primary ?? 'opencode',
        optionalClients: profile.clients?.optional ?? [],
        mcpNotes: (profile.agents?.mcp ?? []).map((mcp) => `${mcp.name}: ${mcp.reason}`),
    };
}
export function generateAgentsMd(profile, analysis) {
    const output = render(readFileSync(TEMPLATE, 'utf8'), varsFor(profile, analysis));
    const lines = output.split('\n').length;
    if (lines > 120)
        throw new TooLongError('AGENTS.md', 120);
    return output;
}

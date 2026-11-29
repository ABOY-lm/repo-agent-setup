import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { evaluate } from "../discovery/expr.js";
import { render } from "../core/render.js";
import { generateEvalCase } from "./evals.js";
export function assetsDir() {
    const source = fileURLToPath(new URL('./skills/', import.meta.url));
    if (existsSync(source))
        return source;
    return fileURLToPath(new URL('../../assets/skills/', import.meta.url));
}
const MANDATORY = [
    { id: 'codebase-context', reason: 'required for every project' },
    { id: 'verification', reason: 'required for every project' },
    { id: 'grill-plan', reason: 'surface assumptions before code' },
    { id: 'test-driven-development', reason: 'failed test before implementation' },
    { id: 'handoff', reason: 'carry context between sessions' },
    { id: 'superpowers-flow', reason: 'brainstorm to subagent review' },
    { id: 'design-system', reason: 'capture or design the UI system' },
];
export function selectSkills(profile, analysis, specs) {
    const selected = MANDATORY.map((entry) => ({ ...entry, source: 'builtin' }));
    const scope = {
        ...profile,
        profile: profile.profile ?? 'custom',
        'architecture.contracts': profile.architecture?.contracts ?? [],
        'security.auth.mechanism': profile.security?.auth?.mechanism ?? '',
        'platforms.requirements.offline': profile.platforms?.requirements?.offline ?? false,
        'development.ci.checks': profile.development?.ci?.checks ?? [],
    };
    for (const spec of specs.values()) {
        for (const option of spec.optionalSkills) {
            if (!evaluate(option.when, scope))
                continue;
            if (selected.some((s) => s.id === option.id))
                continue;
            selected.push({ id: option.id, source: 'profile', reason: `${spec.id}: ${option.when}` });
        }
    }
    for (const desired of profile.agents?.desiredSkills ?? []) {
        if (typeof desired !== 'string')
            continue;
        const id = desired.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (!id || selected.some((s) => s.id === id))
            continue;
        selected.push({ id, source: 'user', reason: 'requested in the agents section' });
    }
    return selected;
}
function descriptor(id, c) {
    const area = c.areas[0] ?? 'the main module';
    const contract = c.contracts[0] ?? 'the local contract';
    const generic = {
        trigger: `working on ${id.replaceAll('-', ' ')} in ${area}`,
        principle: 'Keep the change in the smallest owning module and prove it with project evidence.',
        whenList: [`The task touches ${area}`, 'A change could cross a package or platform boundary'],
        notWhenList: ['The task is unrelated to this domain', 'The user only wants a general explanation'],
        workflow: [
            `1. Read \`AGENTS.md\` and the current files in ${area}.`,
            `2. Check the declared boundary rules before editing: ${c.boundaries[0] ?? 'no deep imports'}.`,
            `3. Make the smallest change that satisfies the request.`,
            `4. Run \`${c.test}\` and read the output.`,
        ],
        quick: [`canonical check: \`${c.test}\``, `known contract: ${contract}`, `ownership: ${area}`],
        mistakes: ['Inventing a command that is not in the manifest', 'Assuming a file exists without reading it'],
        stops: ['Stop when the change leaves the owning module and ask before crossing a boundary', 'Stop when evidence is missing'],
        references: ['checklist.md'],
    };
    const overrides = {
        'codebase-context': {
            trigger: `locating code, choosing a package boundary, or checking ${area} before adding a helper`,
            principle: 'Orient from the current checkout; repository facts override memory.',
            whenList: [`Before editing in ${area}`, 'When a task crosses modules, contracts or platform boundaries'],
            workflow: [
                `1. Read \`AGENTS.md\` and the nearest manifest for ${area}.`,
                `2. Reuse existing public entrypoints; search for a helper before adding one.`,
                `3. Read [architecture.md](references/architecture.md) when crossing a module boundary.`,
                `4. Re-check paths and commands before documenting them.`,
            ],
            quick: [`areas: ${c.areas.join(', ') || area}`, `contracts: ${c.contracts.join(', ') || contract}`, `boundaries: ${c.boundaries.join(', ') || 'none'}`],
            references: ['architecture.md', 'common.md'],
        },
        verification: {
            trigger: `checking a change in ${area}: canonical ${c.test}, CI parity and evidence`,
            principle: 'A check counts only when its output was read; never claim more than was verified.',
            whenList: ['Before handing a change back', 'When a reviewer asks for test evidence'],
            notWhenList: ['The user only wants a plan or an explanation', 'A broad suite was explicitly requested'],
            workflow: [
                `1. Identify the smallest check covering the change.`,
                `2. Run \`${c.test}\` or the focused command; read the output.`,
                `3. Compare with CI: ${c.boundaries[0] ?? 'the declared CI checks'}.`,
                `4. Record evidence and state what was not verified.`,
            ],
            quick: [`canonical: \`${c.test}\``, 'do not run broad suites by default', 'evidence: command output'],
            mistakes: ['Claiming a pass without output', 'Running every test by default', 'Treating a type check as a behavior check'],
            stops: ['Stop if the check fails and report it', 'Stop if required evidence cannot be produced'],
            references: ['checklist.md'],
        },
        'grill-plan': {
            trigger: `planning a feature or change in ${area}; stress-testing assumptions before code`,
            principle: 'A shared understanding before code beats a wrong assumption corrected after code.',
            whenList: ['A feature or refactor needs a plan', 'A requirement feels vague or contradictory'],
            notWhenList: ['The change is a one-line fix', 'The user only wants an explanation'],
            workflow: [
                '1. Ask one question at a time and explain briefly why each matters.',
                '2. If a question can be answered from the codebase, read it instead of asking.',
                `3. Write a short plan covering purpose, boundaries, success criteria in ${area}.`,
                '4. Show the plan, then ask me one question at a time about the riskiest assumption; do not end the turn and wait for me to write a message.',
                '5. Keep asking until the plan is confirmed in the conversation, then proceed.',
            ],
            quick: ['one question at a time', 'read code before asking', 'ask after the plan, never stop'],
            mistakes: ['Charging ahead on a vague plan', 'Asking questions the code already answers'],
            stops: ['Stop when the user changes the goal', 'Stop when success criteria are still unclear'],
            references: ['checklist.md'],
        },
        'test-driven-development': {
            trigger: `implementing a change in ${area} that needs a failing test first`,
            principle: 'If the test was not seen failing, it does not prove the fix.',
            whenList: ['Adding a behavior or fixing a bug', 'Refactoring code with tests'],
            notWhenList: ['Pure configuration or documentation', 'A throwaway prototype'],
            workflow: [
                '1. Write one minimal test for the desired behavior.',
                `2. Run ${c.test} and watch it fail for the expected reason.`,
                '3. Write the smallest implementation that makes it pass.',
                `4. Run ${c.test} again and confirm a clean suite.`,
            ],
            quick: [`canonical check: \`${c.test}\``, 'red then green', 'one behavior per test'],
            mistakes: ['Writing code before the test', 'Testing implementation instead of behavior'],
            stops: ['Stop if the test passes before the change', 'Stop if the suite is not clean'],
            references: ['checklist.md'],
        },
        handoff: {
            trigger: `handing work in ${area} to a fresh session or another agent`,
            principle: 'A handoff carries intent and decisions, not duplicated files.',
            whenList: ['Context is near its limit', 'Work moves to a new session or worktree'],
            notWhenList: ['The session will continue in place', 'A short answer suffices'],
            workflow: [
                '1. Write a compact handoff document: purpose, decisions, open questions.',
                '2. List suggested skills and pointers to existing artifacts.',
                `3. Name the canonical check: \`${c.test}\`.`,
                '4. Keep it short enough to paste into a fresh session.',
            ],
            quick: ['purpose and decisions', 'suggested skills', 'artifact pointers'],
            mistakes: ['Copying whole files into the handoff', 'Omitting unresolved questions'],
            stops: ['Stop when the next step is not named'],
            references: ['checklist.md'],
        },
        'superpowers-flow': {
            trigger: `running a multi-step development flow in ${area}: brainstorm, plan, implement, review`,
            principle: 'Use the local Superpowers workflow skills; do not clone external repositories.',
            whenList: ['A task spans planning, implementation and review', 'Multiple agents or worktrees are involved'],
            notWhenList: ['A single small edit', 'The user asked for a direct change'],
            workflow: [
                '1. Use the locally installed `brainstorming` skill to refine the idea.',
                '2. Use `writing-plans` for the approved design, with exact files and checks.',
                '3. After the plan, ask me one question at a time until it is confirmed; do not end the turn waiting for a message.',
                '4. Implement with `test-driven-development`.',
                '5. Use `requesting-code-review` and the read-only `reviewer` agent before merging.',
            ],
            quick: ['local skills only', 'brainstorm → plan → TDD → review', 'no external clone'],
            mistakes: ['Cloning the tool repository for skills', 'Skipping the plan on a multi-step task'],
            stops: ['Stop if a required local skill is unavailable', 'Stop when review finds a Critical issue'],
            references: ['checklist.md'],
        },
        'design-system': {
            trigger: `capturing or designing the UI system in ${area}: colors, contrast, typography, components`,
            principle: 'A design is either read from evidence or approved by the user; never guessed.',
            whenList: ['An existing project needs its design documented', 'A new UI needs colors, contrast and components decided'],
            notWhenList: ['The task is backend-only with no UI', 'The user wants a one-line style tweak'],
            workflow: [
                '1. First read docs/agents/DESIGN.md; if it already exists, treat it as the source of truth and preserve user edits — never overwrite it.',
                '2. Existing project: read theme files, CSS variables, Tailwind config and components; collect file:line evidence.',
                `3. New project: ask one question at a time about purpose, audience, colors, contrast target (WCAG AA/AAA), typography, spacing, radius, motion, components, features, responsive and accessibility.`,
                '4. Show mockups (text sketches or an HTML preview), then ask me one question at a time about the design; do not end the turn and wait for me to write a message.',
                '5. Keep asking until the design is approved in the conversation, then update or create docs/agents/DESIGN.md with tokens, contrast pairs, type/spacing scales, components, states, breakpoints, a11y checks, decisions and open questions.',
            ],
            quick: ['existing: read and cite', 'new: ask then mock up', 'DESIGN.md is source of truth'],
            mistakes: ['Guessing colors without evidence', 'Writing DESIGN.md before mockups are approved', 'Overwriting user design decisions'],
            stops: ['Stop when evidence is missing and mark it as an assumption', 'Stop until the user approves the mockups'],
            references: ['design-checklist.md', 'checklist.md'],
        },
        'security-review': {
            trigger: `reviewing auth, permissions or sensitive data in ${area} (${c.auth})`,
            principle: 'Treat permissions and destructive actions as security boundaries, not details.',
            whenList: ['A change touches auth, roles, credentials or destructive actions'],
            workflow: [`1. Locate the ownership and permission check near ${area}.`, `2. Verify no credential is written to a file.`, `3. Run \`${c.test}\` with a focused security test.`],
            quick: [`auth: ${c.auth}`, 'no credentials in generated files'],
            references: ['checklist.md'],
        },
    };
    return { ...generic, ...overrides[id] };
}
const DESIGN_CHECKLIST = [
    '# Design Checklist',
    '',
    '## Tokens',
    '- Name semantic tokens (surface, text, border, accent); record each value and its source file:line.',
    '- Example: `--color-surface: #0b1020` (theme.css:12).',
    '## Contrast',
    '- Test text/background pairs against WCAG AA (4.5:1) and AAA (7:1); record the target and measured ratios.',
    '- Example: body text #e6e6e6 on #0b1020 = 14.8:1 (AA/AAA).',
    '## Typography',
    '- Record font families, the type scale (sizes, weights, line heights) and where each is used.',
    '- Example: display 32/1.2, body 16/1.5, caption 13/1.4.',
    '## Spacing',
    '- Record the spacing scale and its unit; note the base grid.',
    '- Example: 4, 8, 12, 16, 24, 32, 48 px on a 4 px grid.',
    '## Motion',
    '- Record durations, easing and reduced-motion behavior.',
    '- Example: 150 ms ease-out; respect prefers-reduced-motion.',
    '## Components',
    '- Inventory the component set and the library/provider in use.',
    '- Example: Button, Input, Dialog, Tabs from the project UI library.',
    '## States',
    '- For each interactive component document default, hover, focus, active, disabled, loading and error states.',
    '## Responsive',
    '- Record breakpoints and layout changes at each size.',
    '- Example: 640, 768, 1024, 1280 px; sidebar collapses below 768.',
    '## Accessibility',
    '- Check keyboard navigation, visible focus, ARIA roles/labels, touch target size and reduced motion.',
    '## Decisions',
    '- Log each decided item with the reason and the evidence or approval behind it.',
    '## Open Questions',
    '- List unresolved choices with the person who must decide and what happens if they are left open.',
    '',
].join('\n');
export function generateSkill(id, profile, analysis, selection) {
    const template = readFileSync(`${assetsDir()}base.md`, 'utf8');
    const test = profile.development?.commands?.test ?? 'the canonical test command';
    const areas = (profile.architecture?.areas ?? []).map((a) => a.path);
    const contracts = (profile.architecture?.contracts ?? []).map((c) => `${c.path} (${c.kind})`);
    const boundaries = profile.architecture?.dependencyRules ?? [];
    const auth = profile.security?.auth?.mechanism ?? 'none';
    const detail = descriptor(id, { test, areas, contracts, boundaries, auth });
    const nouns = [analysis.target.name, ...areas.slice(0, 2)].join(', ');
    const description = `Use when ${detail.trigger} in ${nouns}`.slice(0, 500);
    const title = id.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
    const body = render(template, {
        id,
        title,
        description,
        triggers: `${detail.trigger} in ${nouns}`.slice(0, 450),
        principle: detail.principle,
        whenList: detail.whenList,
        notWhenList: detail.notWhenList,
        workflow: detail.workflow,
        quick: detail.quick,
        mistakes: detail.mistakes,
        stops: detail.stops,
        references: detail.references,
    });
    const artifacts = [{ path: `.agents/skills/${id}/SKILL.md`, kind: 'file', content: body, skillId: id, source: selection.source }];
    for (const reference of detail.references) {
        const content = reference === 'architecture.md'
            ? ['# Architecture', '', ...areas.map((a) => `- ${a}`), '', '## Boundaries', '', ...boundaries.map((b) => `- ${b}`)].join('\n')
            : reference === 'common.md'
                ? ['# Reusable helpers', '', ...(profile.architecture?.pureLogic ?? []).map((p) => `- ${p}`), '', 'Search these before creating a new utility.'].join('\n')
                : reference === 'design-checklist.md'
                    ? DESIGN_CHECKLIST
                    : ['# Checklist', '', `- canonical command: \`${test}\``, ...contracts.map((c) => `- contract: ${c}`), ...boundaries.map((b) => `- boundary: ${b}`)].join('\n');
        artifacts.push({ path: `.agents/skills/${id}/references/${reference}`, kind: 'file', content: `${content}\n`, skillId: id });
    }
    return artifacts;
}
export { generateEvalCase };

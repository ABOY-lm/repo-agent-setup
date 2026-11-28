const CHECKLIST = [
    'correctness',
    'regressions',
    'security',
    'authentication and permissions',
    'contracts',
    'destructive actions',
    'test evidence',
    'AGENTS.md violations',
    'unsupported claims',
];
function body(profile) {
    const focus = profile.agents?.reviewer?.focus ?? CHECKLIST;
    return [
        'Review the current changes. Never edit files.',
        '',
        'Report findings in severity order with file:line references. Check:',
        ...focus.map((item) => `- ${item}`),
        '',
        'Every claim must cite evidence. State explicitly what you did not verify.',
    ].join('\n');
}
export function generateReviewer(client, profile) {
    if (client === 'opencode') {
        return {
            path: '.opencode/agents/reviewer.md',
            kind: 'file',
            content: [
                '---',
                'description: Reviews changes for correctness, security and missing evidence',
                'mode: subagent',
                'permissions:',
                '  - { action: edit, resource: "*", effect: deny }',
                '  - { action: shell, resource: "*", effect: deny }',
                '---',
                '',
                body(profile),
            ].join('\n'),
        };
    }
    if (client === 'claude') {
        return {
            path: '.claude/agents/reviewer.md',
            kind: 'file',
            content: ['---', 'name: reviewer', 'description: Read-only code reviewer', 'tools: Read, Grep, Glob', '---', '', body(profile)].join('\n'),
        };
    }
    return null;
}

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
export { writeAnalysisReport } from "./report.js";
import { analyzeAgents } from "./agents.js";
import { analyzeCommands } from "./commands.js";
import { analyzeContracts } from "./contracts.js";
import { findContradictions } from "./contradictions.js";
import { analyzeLayout } from "./layout.js";
import { deriveRisks } from "./risks.js";
import { analyzeSecurity } from "./security.js";
import { isPublished, analyzeStack } from "./stack.js";
export async function analyze(root) {
    const stack = await analyzeStack(root);
    const layout = await analyzeLayout(root, stack);
    const { commands, evidence } = await analyzeCommands(root, stack);
    const contracts = await analyzeContracts(root);
    const security = await analyzeSecurity(root);
    const existing = await analyzeAgents(root);
    const contradictions = await findContradictions(root, stack, commands);
    const hasMigrations = ['migrations', 'prisma', 'drizzle', 'alembic'].some((dir) => existsSync(join(root, dir)));
    const hasDatabase = hasMigrations || existsSync(join(root, 'pyproject.toml')) || existsSync(join(root, 'prisma'));
    const risks = deriveRisks(security, hasMigrations, hasDatabase);
    const facts = [];
    let counter = 0;
    function addFact(key, statement, found = [], value = null) {
        facts.push({ id: `F-${String(++counter).padStart(3, '0')}`, key, statement, evidence: found, confidence: found.length > 0 ? 1 : 0.7, value });
    }
    let name = basename(root);
    const pkgPath = join(root, 'package.json');
    if (existsSync(pkgPath)) {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
        if (pkg.name)
            name = pkg.name;
    }
    addFact('stack.languages', `Languages: ${stack.languages.map((l) => l.name).join(', ') || 'none'}`, stack.languages.map((l) => ({ path: 'package.json' })), stack.languages);
    for (const framework of stack.frameworks)
        addFact('stack.frameworks', `Framework ${framework.name} detected`, framework.evidence, framework.name);
    addFact('stack.packageManager', `Package manager: ${stack.packageManagers.join(', ') || 'none'}`, [{ path: 'package.json' }], stack.packageManagers[0]);
    for (const [key, value] of Object.entries(commands)) {
        addFact(`development.commands.${key}`, `Canonical ${key} command: ${value}`, evidence[key] ?? [], value);
    }
    addFact('layout.directories', `Top-level directories: ${layout.directories.map((d) => d.path).join(', ') || 'none'}`, [], layout.directories);
    if (layout.workspaces?.length)
        addFact('layout.workspaces', `Workspaces: ${layout.workspaces.map((w) => w.path).join(', ')}`, [{ path: 'pnpm-workspace.yaml' }], layout.workspaces);
    for (const boundary of layout.platformBoundaries)
        addFact('layout.platformBoundary', `Platform boundary at ${boundary.path}`, [{ path: boundary.path }], boundary.kind);
    for (const contract of contracts)
        addFact('architecture.contracts', `${contract.kind} contract at ${contract.path}`, [{ path: contract.path }], contract);
    if (security.auth.mechanism)
        addFact('security.auth.mechanism', `Auth: ${security.auth.mechanism} via ${security.auth.provider ?? 'unknown'}`, [], security.auth.mechanism);
    for (const contradiction of contradictions)
        addFact('contradiction', contradiction.statement, contradiction.evidence, contradiction.id);
    for (const risk of risks)
        addFact('risk', risk.statement, risk.evidence, risk.id);
    const published = isPublished(stack, root);
    const hasMobileNative = layout.platformBoundaries.some((b) => b.kind === 'native-module');
    const hasServer = stack.frameworks.some((f) => ['fastapi', 'django', 'express', 'nest', 'next'].includes(f.name)) || existsSync(join(root, 'Dockerfile'));
    return {
        root,
        target: { name, vcs: existsSync(join(root, '.git')) ? 'git' : 'none', commit: null },
        stack,
        layout,
        commands,
        contracts,
        security,
        existing,
        contradictions,
        risks,
        facts,
        ignored: layout.ignored,
        generatedFiles: layout.generated,
        hasWorkspaces: Boolean(layout.workspaces?.length),
        hasMobileNative,
        hasServer,
        published,
        empty: readdirSyncSafe(root).length === 0,
    };
}
function readdirSyncSafe(root) {
    try {
        return readdirSync(root);
    }
    catch {
        return [];
    }
}

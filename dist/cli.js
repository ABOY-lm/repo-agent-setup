import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyze, writeAnalysisReport } from "./analysis/index.js";
import { applicableQuestions, loadCatalog } from "./discovery/catalog.js";
import { buildBrief } from "./discovery/brief.js";
import { runFallbackInterview } from "./discovery/fallback.js";
import { loadDiscovery, recordAnswer, runDiscover } from "./discovery/state.js";
import { diagnose, fix, formatDiagnostics } from "./doctor/index.js";
import { checkEvals, recordResults, writeRunBrief } from "./evals/index.js";
import { planArtifacts } from "./generate/index.js";
import { runInstall } from "./install/index.js";
import { readManifest } from "./manifest/read-write.js";
import { runRemove } from "./remove/index.js";
import { runSetupCommand } from "./setup-command.js";
import { runUpdate } from "./update/index.js";
import { VERSION } from "./version.js";
export const COMMANDS = [
    'discover',
    'answer',
    'analyze',
    'plan',
    'install',
    'doctor',
    'update',
    'remove',
    'eval',
    'setup-command',
];
function stdio() {
    return {
        out: (message) => process.stdout.write(`${message}\n`),
        err: (message) => process.stderr.write(`${message}\n`),
    };
}
function help() {
    return [
        `repo-agent-setup ${VERSION}`,
        '',
        'Usage: repo-agent-setup <command> [target] [flags]',
        '',
        'Commands:',
        ...COMMANDS.map((command) => `  ${command}`),
        '',
        'Flags: --json, --quiet, --verbose, --no-color, --cwd <path>',
        '',
        'Global command: setup-command [--out <path>] [--check] [--print]',
    ].join('\n');
}
async function runAnalyze(args, io) {
    let target = '.';
    let json = false;
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--json')
            json = true;
        else if (arg === '--cwd')
            target = args[++i] ?? '.';
        else if (arg && !arg.startsWith('--'))
            target = arg;
    }
    const root = resolve(process.cwd(), target);
    if (!existsSync(root)) {
        io.err(`not found: ${target}`);
        return 4;
    }
    const result = await analyze(root);
    const report = await writeAnalysisReport(root, result);
    if (json)
        io.out(JSON.stringify(result));
    else {
        io.out(`Analyzed ${result.target.name}: ${result.facts.length} facts, ${result.stack.frameworks.length} frameworks`);
        for (const fact of result.facts)
            io.out(`  ${fact.id} ${fact.key}: ${fact.statement}`);
        io.out(`Report: ${report}`);
    }
    return 0;
}
function parseArgs(args) {
    const flags = {};
    let target = '.';
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (!arg)
            continue;
        if (arg.startsWith('--')) {
            const key = arg.slice(2);
            const next = args[i + 1];
            if (next !== undefined && !next.startsWith('--')) {
                flags[key] = next;
                i++;
            }
            else
                flags[key] = true;
        }
        else
            target = arg;
    }
    return { target, flags };
}
async function runDiscoverCommand(args, io) {
    const { target, flags } = parseArgs(args);
    const root = resolve(process.cwd(), target);
    if (!existsSync(root)) {
        io.err(`not found: ${target}`);
        return 4;
    }
    const state = await runDiscover(root, { json: flags.json === true });
    if (flags.json === true) {
        io.out(JSON.stringify(state));
        return 0;
    }
    if (flags.status === true) {
        io.out(`profile=${state.profile} confidence=${state.confidence} open=${state.openQuestions.length}`);
        for (const id of state.openQuestions)
            io.out(`  ${id}`);
        return 0;
    }
    const catalog = await loadCatalog();
    const questions = applicableQuestions(catalog, { profile: state.profile });
    io.out(buildBrief(await analyze(root), state, questions));
    if (flags.fallback === true) {
        const analysis = await analyze(root);
        const answered = await runFallbackInterview(questions, state, async (question, raw) => {
            const result = await recordAnswer(root, analysis, question, raw, { rationale: 'fallback interview' });
            if (result.rejected)
                io.err(`${question.id}: ${result.rejected.join(', ')}`);
        });
        io.out(`Recorded ${answered} answers.`);
    }
    return 0;
}
async function runAnswerCommand(args, io) {
    const { target, flags } = parseArgs(args);
    const root = resolve(process.cwd(), target);
    if (!existsSync(root)) {
        io.err(`not found: ${target}`);
        return 4;
    }
    const id = typeof flags.id === 'string' ? flags.id : '';
    const catalog = await loadCatalog();
    const question = catalog.find((q) => q.id === id);
    if (!question) {
        io.err(`unknown question id: ${id}`);
        return 2;
    }
    let raw = typeof flags.value === 'string' ? flags.value : typeof flags.json === 'string' ? flags.json : '';
    if (typeof flags.file === 'string')
        raw = readFileSync(resolve(process.cwd(), flags.file), 'utf8');
    let state = await loadDiscovery(root);
    if (!state)
        state = await runDiscover(root);
    const analysis = await analyze(root);
    const result = await recordAnswer(root, analysis, question, raw, {
        rationale: typeof flags.rationale === 'string' ? flags.rationale : '',
        kind: typeof flags.kind === 'string' ? flags.kind : undefined,
    });
    if (result.rejected) {
        io.err(result.rejected.join(', '));
        return 3;
    }
    io.out(`${id} recorded; confidence=${result.state.confidence}; open=${result.state.openQuestions.length}`);
    return 0;
}
async function runCommand(command, args, io) {
    const { target, flags } = parseArgs(args);
    const root = resolve(process.cwd(), target);
    if (!existsSync(root)) {
        io.err(`not found: ${target}`);
        return 4;
    }
    const profile = typeof flags.profile === 'string' ? flags.profile : 'custom';
    const client = typeof flags.client === 'string' ? flags.client : 'opencode';
    if (command === 'plan') {
        const analysis = await analyze(root);
        const artifacts = await planArtifacts(profileFromYaml(root, profile, analysis, client), analysis, { clients: [client] });
        io.out(`profile=${profile} client=${client} files=${artifacts.length}`);
        for (const artifact of artifacts)
            io.out(`  ${artifact.path}`);
        return 0;
    }
    if (command === 'install') {
        try {
            const result = await runInstall(root, {
                profile, client, yes: flags.yes === true, dryRun: flags.dryRun === true,
                mcp: flags.mcp !== false, adopt: flags.adopt === true, force: flags.force === true,
            });
            io.out(`status=${result.status} changed=${result.changed.length} conflicts=${result.conflicts.length}`);
            for (const conflict of result.conflicts)
                io.out(`  conflict: ${conflict.path}`);
            return result.status === 'ok' ? 0 : 3;
        }
        catch (error) {
            const coded = error;
            io.err(coded.message);
            return coded.code ?? 1;
        }
    }
    if (command === 'doctor') {
        const diagnostics = await diagnose(root, { json: flags.json === true });
        if (flags.fix === true)
            for (const action of await fix(root, diagnostics))
                io.out(action);
        io.out(formatDiagnostics(diagnostics, { json: flags.json === true }));
        return diagnostics.some((diagnostic) => diagnostic.severity === 'error') ? 3 : 0;
    }
    if (command === 'update') {
        const result = await runUpdate(root, { dryRun: flags.dryRun === true, prune: flags.prune === true, force: flags.force === true });
        io.out(`status=${result.status} changed=${result.changed.length} proposals=${result.proposals.length} retired=${result.retired.length}`);
        return result.status === 'ok' ? 0 : 3;
    }
    if (command === 'remove') {
        const result = await runRemove(root, {
            dryRun: flags.dryRun === true, yes: flags.yes === true,
            purgeAnalysis: flags.purgeAnalysis === true, purgeProfile: flags.purgeProfile === true,
            force: flags.force === true,
        });
        io.out(`removed=${result.removed.length} kept=${result.kept.length} warnings=${result.warnings.length}`);
        for (const warning of result.warnings)
            io.out(`  ${warning}`);
        return 0;
    }
    if (command === 'eval') {
        if (typeof flags.record === 'string') {
            const result = await recordResults(root, resolve(process.cwd(), flags.record));
            io.out(`accepted=${result.accepted.length} rejected=${result.rejected.length}`);
            return result.rejected.length > 0 ? 3 : 0;
        }
        io.out(writeRunBrief(root));
        const diagnostics = await checkEvals(root);
        io.out(formatDiagnostics(diagnostics, { json: flags.json === true }));
        return diagnostics.some((diagnostic) => diagnostic.severity === 'error') ? 3 : 0;
    }
    return 1;
}
function profileFromYaml(root, _fallback, _analysis, client) {
    const { profileFromAnalysis } = requireInstall();
    return profileFromAnalysis(_analysis, { profile: _fallback, client });
}
import { profileFromAnalysis as requireProfile } from "./install/index.js";
function requireInstall() {
    return { profileFromAnalysis: requireProfile };
}
export async function main(argv, io = stdio()) {
    const [command] = argv;
    if (command === '--version' || command === '-v') {
        io.out(VERSION);
        return 0;
    }
    if (command === '--help' || command === '-h' || command === undefined) {
        io.out(help());
        return 0;
    }
    if (!COMMANDS.includes(command)) {
        io.err(`unknown command: ${command}`);
        return 2;
    }
    if (command === 'setup-command')
        return runSetupCommand(argv.slice(1), io);
    if (command === 'analyze')
        return runAnalyze(argv.slice(1), io);
    if (command === 'discover')
        return runDiscoverCommand(argv.slice(1), io);
    if (command === 'answer')
        return runAnswerCommand(argv.slice(1), io);
    return runToolCommand(command, argv.slice(1), io);
}
async function runToolCommand(command, args, io) {
    const { target, flags } = parseArgs(args);
    const root = resolve(process.cwd(), target);
    if (!existsSync(root)) {
        io.err(`not found: ${target}`);
        return 4;
    }
    if (command === 'plan') {
        const analysis = await analyze(root);
        const manifest = await readManifest(root);
        const profile = manifest?.profile ?? 'custom';
        const artifacts = await planArtifacts({ profile, clients: { primary: manifest?.clients.primary ?? 'opencode', optional: [] } }, analysis);
        io.out(`profile=${profile} artifacts=${artifacts.length}`);
        for (const artifact of artifacts)
            io.out(`  ${artifact.path}`);
        return 0;
    }
    const manifest = await readManifest(root);
    const force = flags.force === true;
    const confirmToken = typeof flags['confirm-token'] === 'string' ? flags['confirm-token'] : '';
    if (force && confirmToken !== (manifest?.profile ?? '')) {
        io.err('--force requires --confirm-token matching the manifest profile');
        return 3;
    }
    if (command === 'install') {
        try {
            const result = await runInstall(root, {
                profile: flags.profile ?? 'web',
                client: flags.client ?? 'opencode',
                yes: flags.yes === true,
                dryRun: flags['dry-run'] === true,
                mcp: flags['no-mcp'] !== true,
                adopt: flags.adopt === true,
                force,
            });
            io.out(`status=${result.status} changed=${result.changed.length} conflicts=${result.conflicts.length}`);
            for (const entry of result.conflicts)
                io.out(`  conflict: ${entry.path}`);
            return result.status === 'ok' ? 0 : 3;
        }
        catch (error) {
            io.err(error.message);
            return error.code ?? 1;
        }
    }
    if (command === 'doctor') {
        const diagnostics = await diagnose(root, { json: flags.json === true });
        io.out(formatDiagnostics(diagnostics, { json: flags.json === true }));
        if (flags.fix === true) {
            const actions = await fix(root, diagnostics);
            for (const action of actions)
                io.out(`fixed: ${action}`);
        }
        return diagnostics.some((entry) => entry.severity === 'error') ? 3 : 0;
    }
    if (command === 'update') {
        const result = await runUpdate(root, { dryRun: flags['dry-run'] === true, prune: flags.prune === true, force });
        io.out(`status=${result.status} changed=${result.changed.length} conflicts=${result.conflicts.length} retired=${result.retired.length}`);
        return result.status === 'ok' ? 0 : 3;
    }
    if (command === 'remove') {
        const result = await runRemove(root, {
            dryRun: flags['dry-run'] === true,
            yes: flags.yes === true,
            purgeAnalysis: flags['purge-analysis'] === true,
            purgeProfile: flags['purge-profile'] === true,
        });
        io.out(`removed=${result.removed.length} kept=${result.kept.length} warnings=${result.warnings.length}`);
        return 0;
    }
    if (command === 'eval') {
        if (typeof flags.record === 'string') {
            const result = await recordResults(root, resolve(process.cwd(), flags.record));
            io.out(`accepted=${result.accepted.length} rejected=${result.rejected.length}`);
            return result.rejected.length > 0 ? 3 : 0;
        }
        const brief = writeRunBrief(root);
        const diagnostics = await checkEvals(root);
        io.out(`brief=${brief} issues=${diagnostics.length}`);
        for (const diagnostic of diagnostics)
            io.out(`${diagnostic.severity}: ${diagnostic.id} — ${diagnostic.message}`);
        return diagnostics.some((entry) => entry.severity === 'error') ? 3 : 0;
    }
    io.err(`${command}: not implemented yet`);
    return 1;
}

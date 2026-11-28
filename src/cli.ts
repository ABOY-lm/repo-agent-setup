import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyze, writeAnalysisReport } from './analysis/index.ts';
import { applicableQuestions, loadCatalog } from './discovery/catalog.ts';
import { buildBrief } from './discovery/brief.ts';
import { runFallbackInterview } from './discovery/fallback.ts';
import { loadDiscovery, recordAnswer, runDiscover } from './discovery/state.ts';
import { VERSION } from './version.ts';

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
] as const;

export interface IO {
  out(message: string): void;
  err(message: string): void;
}

function stdio(): IO {
  return {
    out: (message) => process.stdout.write(`${message}\n`),
    err: (message) => process.stderr.write(`${message}\n`),
  };
}

function help(): string {
  return [
    `repo-agent-setup ${VERSION}`,
    '',
    'Usage: repo-agent-setup <command> [target] [flags]',
    '',
    'Commands:',
    ...COMMANDS.map((command) => `  ${command}`),
    '',
    'Flags: --json, --quiet, --verbose, --no-color, --cwd <path>',
  ].join('\n');
}

async function runAnalyze(args: string[], io: IO): Promise<number> {
  let target = '.';
  let json = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--json') json = true;
    else if (arg === '--cwd') target = args[++i] ?? '.';
    else if (arg && !arg.startsWith('--')) target = arg;
  }
  const root = resolve(process.cwd(), target);
  if (!existsSync(root)) {
    io.err(`not found: ${target}`);
    return 4;
  }
  const result = await analyze(root);
  const report = await writeAnalysisReport(root, result);
  if (json) io.out(JSON.stringify(result));
  else {
    io.out(`Analyzed ${result.target.name}: ${result.facts.length} facts, ${result.stack.frameworks.length} frameworks`);
    for (const fact of result.facts) io.out(`  ${fact.id} ${fact.key}: ${fact.statement}`);
    io.out(`Report: ${report}`);
  }
  return 0;
}

function parseArgs(args: string[]): { target: string; flags: Record<string, string | boolean> } {
  const flags: Record<string, string | boolean> = {};
  let target = '.';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) continue;
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith('--')) { flags[key] = next; i++; }
      else flags[key] = true;
    } else target = arg;
  }
  return { target, flags };
}

async function runDiscoverCommand(args: string[], io: IO): Promise<number> {
  const { target, flags } = parseArgs(args);
  const root = resolve(process.cwd(), target);
  if (!existsSync(root)) { io.err(`not found: ${target}`); return 4; }
  const state = await runDiscover(root, { json: flags.json === true });
  if (flags.json === true) { io.out(JSON.stringify(state)); return 0; }
  if (flags.status === true) {
    io.out(`profile=${state.profile} confidence=${state.confidence} open=${state.openQuestions.length}`);
    for (const id of state.openQuestions) io.out(`  ${id}`);
    return 0;
  }
  const catalog = await loadCatalog();
  const questions = applicableQuestions(catalog, { profile: state.profile });
  io.out(buildBrief(await analyze(root), state, questions));
  if (flags.fallback === true) {
    const analysis = await analyze(root);
    const answered = await runFallbackInterview(questions, state, async (question, raw) => {
      const result = await recordAnswer(root, analysis, question, raw, { rationale: 'fallback interview' });
      if (result.rejected) io.err(`${question.id}: ${result.rejected.join(', ')}`);
    });
    io.out(`Recorded ${answered} answers.`);
  }
  return 0;
}

async function runAnswerCommand(args: string[], io: IO): Promise<number> {
  const { target, flags } = parseArgs(args);
  const root = resolve(process.cwd(), target);
  if (!existsSync(root)) { io.err(`not found: ${target}`); return 4; }
  const id = typeof flags.id === 'string' ? flags.id : '';
  const catalog = await loadCatalog();
  const question = catalog.find((q) => q.id === id);
  if (!question) { io.err(`unknown question id: ${id}`); return 2; }
  let raw = typeof flags.value === 'string' ? flags.value : typeof flags.json === 'string' ? flags.json : '';
  if (typeof flags.file === 'string') raw = readFileSync(resolve(process.cwd(), flags.file), 'utf8');
  let state = await loadDiscovery(root);
  if (!state) state = await runDiscover(root);
  const analysis = await analyze(root);
  const result = await recordAnswer(root, analysis, question, raw, {
    rationale: typeof flags.rationale === 'string' ? flags.rationale : '',
    kind: typeof flags.kind === 'string' ? flags.kind as typeof question.kind : undefined,
  });
  if (result.rejected) { io.err(result.rejected.join(', ')); return 3; }
  io.out(`${id} recorded; confidence=${result.state.confidence}; open=${result.state.openQuestions.length}`);
  return 0;
}

export async function main(argv: string[], io: IO = stdio()): Promise<number> {
  const [command] = argv;

  if (command === '--version' || command === '-v') {
    io.out(VERSION);
    return 0;
  }
  if (command === '--help' || command === '-h' || command === undefined) {
    io.out(help());
    return 0;
  }
  if (!(COMMANDS as readonly string[]).includes(command)) {
    io.err(`unknown command: ${command}`);
    return 2;
  }

  if (command === 'analyze') return runAnalyze(argv.slice(1), io);
  if (command === 'discover') return runDiscoverCommand(argv.slice(1), io);
  if (command === 'answer') return runAnswerCommand(argv.slice(1), io);

  io.err(`${command}: not implemented yet`);
  return 1;
}

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyze, writeAnalysisReport } from './analysis/index.ts';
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

  io.err(`${command}: not implemented yet`);
  return 1;
}

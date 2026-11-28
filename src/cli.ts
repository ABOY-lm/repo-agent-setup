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

  io.err(`${command}: not implemented yet`);
  return 1;
}

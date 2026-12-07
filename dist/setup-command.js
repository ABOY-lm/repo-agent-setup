import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
function asset(...parts) {
    return fileURLToPath(new URL(`./templates/${parts.join('/')}`, import.meta.url));
}
// The prompts advertise `npx` because they live in the README. Inside a generated command the
// installed binary is always present (the preflight checks it), and the package is not on the
// npm registry, so never let npx try to download it.
function adapt(text) {
    return text.replaceAll('npx repo-agent-setup', 'repo-agent-setup');
}
function prompt(name) {
    return adapt(readFileSync(asset('prompts', `${name}.md`), 'utf8')).trimEnd();
}
export function renderSetupCommand() {
    return readFileSync(asset('setup-command.md'), 'utf8')
        .replace('{{NEW_PROJECT_PROMPT}}', prompt('new-project'))
        .replace('{{EXISTING_PROJECT_PROMPT}}', prompt('existing-project'));
}
export function setupCommandPath(env = process.env) {
    const configHome = env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.length > 0
        ? env.XDG_CONFIG_HOME
        : join(homedir(), '.config');
    return join(configHome, 'opencode', 'commands', 'setup.md');
}
export function runSetupCommand(args, io) {
    let out = setupCommandPath();
    let check = false;
    let print = false;
    let quiet = false;
    for (let i = 0; i < args.length; i++) {
        const arg = args[i] ?? '';
        if (arg === '--check')
            check = true;
        else if (arg === '--print')
            print = true;
        else if (arg === '--quiet')
            quiet = true;
        else if (arg === '--help' || arg === '-h') {
            io.out('Usage: repo-agent-setup setup-command [--out <path>] [--check] [--print] [--quiet]');
            return 0;
        }
        else if (arg === '--out') {
            const value = args[++i];
            if (!value) {
                io.err('--out needs a path');
                return 2;
            }
            out = resolve(value);
        }
        else if (arg.startsWith('--out='))
            out = resolve(arg.slice('--out='.length));
        else if (arg.startsWith('--')) {
            io.err(`unknown flag: ${arg}`);
            return 2;
        }
        else {
            io.err(`unexpected argument: ${arg}`);
            return 2;
        }
    }
    const expected = renderSetupCommand();
    if (print) {
        io.out(expected);
        return 0;
    }
    let current = null;
    try {
        current = readFileSync(out, 'utf8');
    }
    catch {
        current = null;
    }
    if (current === expected) {
        if (!quiet)
            io.out(`ok: ${out} is current`);
        return 0;
    }
    if (check) {
        io.err(`${current === null ? 'missing' : 'outdated'}: ${out}`);
        if (!quiet)
            io.err('regenerate with: repo-agent-setup setup-command');
        return 1;
    }
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, expected);
    if (!quiet)
        io.out(`wrote ${out}`);
    return 0;
}

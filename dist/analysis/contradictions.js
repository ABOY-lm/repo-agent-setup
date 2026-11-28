import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
function textAt(root, rel) {
    const abs = join(root, rel);
    return existsSync(abs) ? readFileSync(abs, 'utf8') : null;
}
function lineOf(text, needle) {
    const index = text.toLowerCase().indexOf(needle.toLowerCase());
    return index === -1 ? undefined : text.slice(0, index).split('\n').length;
}
export async function findContradictions(root, stack, commands) {
    const out = [];
    const add = (id, statement, evidence, severity = 'warn') => {
        if (!out.some((c) => c.id === id))
            out.push({ id, statement, evidence, severity });
    };
    const readme = textAt(root, 'README.md') ?? '';
    const packageText = textAt(root, 'package.json') ?? '';
    const mentioned = ['pnpm', 'npm', 'yarn', 'bun'].find((pm) => new RegExp(`\\b${pm}\\b`, 'i').test(readme));
    const detected = stack.packageManagers[0];
    if (mentioned && detected && mentioned !== detected) {
        add('package-manager-mismatch', `README says ${mentioned} but the manifest uses ${detected}`, [
            { path: 'README.md', line: lineOf(readme, mentioned) },
            { path: 'package.json', line: lineOf(packageText, 'packageManager') },
            ...stack.lockfiles.slice(0, 1).map((path) => ({ path })),
        ]);
    }
    const scripts = packageText ? (JSON.parse(packageText).scripts ?? {}) : {};
    const workflows = join(root, '.github/workflows');
    if (existsSync(workflows)) {
        for (const file of readdirSync(workflows).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))) {
            const rel = `.github/workflows/${file}`;
            const text = readFileSync(join(root, rel), 'utf8');
            for (const match of text.matchAll(/^\s*-?\s*run:\s*(?:pnpm|npm run|yarn|bun run)\s+([a-zA-Z0-9:_-]+)/gm)) {
                const script = match[1];
                if (!scripts[script]) {
                    add('missing-declared-script', `CI runs ${script} but the manifest has no such script`, [
                        { path: rel, line: text.slice(0, match.index).split('\n').length },
                        { path: 'package.json', note: 'scripts section' },
                    ]);
                }
            }
        }
    }
    const documentedNode = readme.match(/Node(?:\.js)?\s*(\d{2})/i)?.[1];
    const enginesNode = packageText.match(/"node"\s*:\s*[">=~]*\s*(\d{2})/)?.[1];
    if (documentedNode && enginesNode && Number(enginesNode) > Number(documentedNode)) {
        add('runtime-mismatch', `README documents Node ${documentedNode} but engines requires >=${enginesNode}`, [
            { path: 'README.md', line: lineOf(readme, `Node ${documentedNode}`) },
            { path: 'package.json', line: lineOf(packageText, '"node"') },
        ]);
    }
    const tailwindConfig = ['tailwind.config.ts', 'tailwind.config.js', 'tailwind.config.mjs'].find((f) => existsSync(join(root, f)));
    if (tailwindConfig && /do not use tailwind|no tailwind/i.test(readme)) {
        add('styling-claim-mismatch', 'README says Tailwind is not used but a Tailwind config exists', [
            { path: 'README.md', line: lineOf(readme, 'Tailwind') },
            { path: tailwindConfig },
        ]);
    }
    if (commands.test && mentioned && detected && mentioned !== detected && /npm test/.test(readme)) {
        add('test-command-mismatch', `README advertises npm test but the canonical command is ${commands.test}`, [
            { path: 'README.md', line: lineOf(readme, 'npm test') },
            { path: 'package.json', note: 'scripts.test' },
        ]);
    }
    return out;
}

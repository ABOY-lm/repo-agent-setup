import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
function findScriptLine(text, script) {
    const lines = text.split('\n');
    const index = lines.findIndex((line) => new RegExp(`"${script}"\\s*:`).test(line));
    return index === -1 ? undefined : index + 1;
}
export async function analyzeCommands(root, stack) {
    const commands = {};
    const evidence = {};
    const packageText = existsSync(join(root, 'package.json')) ? readFileSync(join(root, 'package.json'), 'utf8') : null;
    const scripts = packageText ? (JSON.parse(packageText).scripts ?? {}) : {};
    const pm = stack.packageManagers[0] ?? 'npm';
    if (packageText) {
        commands.install ??= `${pm} install`;
        evidence.install ??= [{ path: 'package.json', note: 'package manifest' }];
    }
    const scriptMap = {
        dev: 'dev', start: 'dev', build: 'build', test: 'test', lint: 'lint', check: 'typecheck', typecheck: 'typecheck', e2e: 'e2e',
    };
    for (const [script, key] of Object.entries(scriptMap)) {
        if (!scripts[script] || commands[key])
            continue;
        commands[key] = `${pm} ${script}`;
        evidence[key] = [{ path: 'package.json', line: findScriptLine(packageText ?? '', script) }];
    }
    const testScripts = Object.entries(scripts).filter(([name]) => /test|spec/.test(name)).map(([, value]) => value).join(' ');
    let focused = null;
    if (/vitest/.test(testScripts))
        focused = `${pm} exec vitest run <file>`;
    else if (/jest/.test(testScripts))
        focused = `${pm} exec jest <file>`;
    else if (/playwright/.test(testScripts))
        focused = `${pm} exec playwright test <file>`;
    else if (existsSync(join(root, 'pyproject.toml')))
        focused = 'python -m pytest <file>';
    else if (packageText)
        focused = `${pm} test -- <file>`;
    if (focused) {
        commands.testFocused = focused;
        evidence.testFocused = [{ path: 'package.json', note: 'test runner' }];
    }
    const workflows = join(root, '.github', 'workflows');
    if (existsSync(workflows)) {
        for (const file of readdirSync(workflows).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))) {
            const rel = `.github/workflows/${file}`;
            const text = readFileSync(join(root, rel), 'utf8');
            for (const match of text.matchAll(/^\s*-?\s*run:\s*(.+)$/gm)) {
                const run = (match[1] ?? '').trim();
                const scriptName = Object.keys(scripts).find((name) => run === `${pm} ${name}`);
                if (scriptName)
                    evidence[scriptMap[scriptName] ?? scriptName] = [...(evidence[scriptMap[scriptName] ?? scriptName] ?? []), { path: rel, note: run }];
            }
        }
    }
    return { commands, evidence };
}

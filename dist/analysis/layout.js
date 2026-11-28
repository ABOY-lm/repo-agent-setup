import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const GENERATED = ['dist', 'build', 'coverage', '.next', 'out', '.turbo', 'node_modules', 'venv', '.venv'];
function has(root, rel) {
    return existsSync(join(root, rel));
}
export async function analyzeLayout(root, stack) {
    const layout = {
        directories: [],
        entrypoints: [],
        platformBoundaries: [],
        generated: [],
        ignored: [],
    };
    for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('.'))
            continue;
        const abs = join(root, entry.name);
        let fileCount = 0;
        try {
            fileCount = readdirSync(abs).length;
        }
        catch {
            fileCount = 0;
        }
        layout.directories.push({ path: entry.name, fileCount });
    }
    const workspaceText = readText(root, 'pnpm-workspace.yaml');
    if (workspaceText) {
        for (const match of workspaceText.matchAll(/^\s*-\s*([^\s#]+)/gm)) {
            layout.workspaces ??= [];
            layout.workspaces.push({ path: match[1] });
        }
    }
    const pkgText = readText(root, 'package.json');
    if (pkgText) {
        const pkg = JSON.parse(pkgText);
        if (Array.isArray(pkg.workspaces)) {
            layout.workspaces ??= [];
            for (const glob of pkg.workspaces) {
                for (const dir of glob.replace(/\/?\*.*$/, '').split('/')) {
                    if (!layout.workspaces.some((w) => w.path === dir))
                        layout.workspaces.push({ path: dir });
                }
            }
        }
    }
    if (has(root, 'turbo.json') || has(root, 'nx.json'))
        layout.workspaces ??= layout.workspaces ?? [];
    for (const entry of ['src/main.ts', 'src/main.tsx', 'src/index.ts', 'src/app/main.py', 'app', 'pages', 'app/main.py', 'cmd']) {
        if (has(root, entry))
            layout.entrypoints.push(entry);
    }
    for (const native of ['ios', 'android', 'macos', 'windows']) {
        if (has(root, native))
            layout.platformBoundaries.push({ kind: 'native-module', path: native });
    }
    if (has(root, 'app.json') || stack.frameworks.some((f) => f.name === 'expo'))
        layout.platformBoundaries.push({ kind: 'native-module', path: 'app.json' });
    for (const dir of layout.directories) {
        for (const file of listFiles(join(root, dir.path))) {
            if (/\.web\.[jt]sx?$/.test(file))
                layout.platformBoundaries.push({ kind: 'web-bundle', path: file });
        }
    }
    for (const dir of GENERATED)
        if (has(root, dir))
            layout.generated.push(dir);
    const ignoreText = readText(root, '.gitignore');
    if (ignoreText) {
        for (const line of ignoreText.split('\n')) {
            const clean = line.trim().replace(/^\//, '').replace(/\/$/, '');
            if (clean && !clean.startsWith('#') && !clean.startsWith('!'))
                layout.ignored.push(clean);
        }
    }
    return layout;
}
function readText(root, rel) {
    const abs = join(root, rel);
    return existsSync(abs) ? readFileSync(abs, 'utf8') : null;
}
function listFiles(abs, depth = 0) {
    if (depth > 2 || !existsSync(abs) || !statSync(abs).isDirectory())
        return [];
    const out = [];
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
        if (entry.isDirectory())
            out.push(...listFiles(join(abs, entry.name), depth + 1));
        else
            out.push(entry.name);
    }
    return out;
}

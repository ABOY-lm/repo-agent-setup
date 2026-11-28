import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.venv']);
function filesUnder(root, dir = '', depth = 0) {
    if (depth > 3)
        return [];
    const abs = join(root, dir);
    if (!existsSync(abs) || !statSync(abs).isDirectory())
        return [];
    const out = [];
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
        if (SKIP.has(entry.name))
            continue;
        const rel = dir ? `${dir}/${entry.name}` : entry.name;
        if (entry.isDirectory())
            out.push(...filesUnder(root, rel, depth + 1));
        else
            out.push(rel);
    }
    return out;
}
export async function analyzeContracts(root) {
    const contracts = [];
    const add = (kind, name, path) => {
        if (!contracts.some((c) => c.kind === kind && c.path === path))
            contracts.push({ kind, name, path });
    };
    for (const path of filesUnder(root)) {
        if (!/\.(ts|tsx|js|py|graphql|gql)$/.test(path))
            continue;
        let text = '';
        try {
            text = readFileSync(join(root, path), 'utf8');
        }
        catch {
            continue;
        }
        if (/route\.(ts|tsx|js)$/.test(path) || path.includes('pages/api/') || (/FastAPI\(/.test(text) && path.endsWith('.py'))) {
            add('http', 'HTTP routes', path);
        }
        if (/createTRPCRouter|t\.router\(/.test(text))
            add('rpc', 'tRPC router', path);
        if (/\.graphql$|\.gql$/.test(path) && /type Query|type Mutation/.test(text))
            add('graphql', 'GraphQL schema', path);
        if (/EventEmitter|\.subscribe\(/.test(text))
            add('events', 'Event bus', path);
    }
    const pkgPath = join(root, 'package.json');
    if (existsSync(pkgPath)) {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
        if (pkg.exports)
            add('library', 'Public exports', 'package.json');
    }
    return contracts;
}

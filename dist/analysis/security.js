import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
export async function analyzeSecurity(root) {
    const result = {
        auth: { mechanism: null, provider: null },
        roles: [],
        riskyMutations: [],
        sensitiveEnvKeys: [],
    };
    const pkg = existsSync(join(root, 'package.json'))
        ? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
        : {};
    const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    const pyproject = existsSync(join(root, 'pyproject.toml')) ? readFileSync(join(root, 'pyproject.toml'), 'utf8') : '';
    const codeFiles = ['app/auth.py', 'app/main.py', 'src/auth.ts', 'src/middleware.ts', 'packages/auth/src/index.ts'];
    const code = codeFiles.filter((f) => existsSync(join(root, f))).map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
    const corpus = `${Object.keys(deps).join(' ')} ${pyproject} ${code}`;
    if (/next-auth|@auth\/core|nextauth/i.test(corpus)) {
        result.auth.mechanism = 'oauth';
        result.auth.provider = 'auth.js';
    }
    else if (/clerk/i.test(corpus)) {
        result.auth.mechanism = 'oauth';
        result.auth.provider = 'clerk';
    }
    else if (/lucia/i.test(corpus)) {
        result.auth.mechanism = 'session';
        result.auth.provider = 'lucia';
    }
    else if (/passport/i.test(corpus)) {
        result.auth.mechanism = 'session';
        result.auth.provider = 'passport';
    }
    else if (/pyjwt|import jwt|OAuth2PasswordBearer/i.test(corpus)) {
        result.auth.mechanism = 'jwt';
        result.auth.provider = 'oauth2';
    }
    else if (/django\.contrib\.auth/i.test(corpus)) {
        result.auth.mechanism = 'session';
        result.auth.provider = 'django';
    }
    const roleWords = ['admin', 'owner', 'member', 'viewer', 'scope', 'permission', 'tenant'];
    result.roles = roleWords.filter((word) => new RegExp(`\\b${word}s?\\b`, 'i').test(corpus));
    const mutations = [
        ['DELETE', /\bDELETE\b|@app\.delete|router\.delete/],
        ['publish', /\bpublish\(/],
        ['deploy', /\bdeploy\(/],
        ['printer', /\bprinter\b/i],
        ['reboot', /\breboot\b/i],
    ];
    result.riskyMutations = mutations.filter(([, pattern]) => pattern.test(corpus)).map(([name]) => name);
    const envExample = join(root, '.env.example');
    if (existsSync(envExample)) {
        for (const line of readFileSync(envExample, 'utf8').split('\n')) {
            const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=/);
            if (match?.[1])
                result.sensitiveEnvKeys.push(match[1]);
        }
    }
    return result;
}

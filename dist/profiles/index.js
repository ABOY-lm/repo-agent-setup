import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
const PROFILE_IDS = ['minimal', 'web', 'mobile', 'backend', 'library', 'monorepo', 'custom'];
function defaultProfilesDir() {
    const local = fileURLToPath(new URL('../../profiles/', import.meta.url));
    return existsSync(local) ? local : 'profiles';
}
export async function loadProfiles(dir = defaultProfilesDir()) {
    const profiles = new Map();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort()) {
        const spec = parse(readFileSync(join(dir, file), 'utf8'));
        profiles.set(spec.id, spec);
    }
    return profiles;
}
function matches(rule, analysis) {
    const boolKeys = ['hasWorkspaces', 'hasMobileNative', 'hasServer', 'published', 'empty'];
    if (boolKeys.includes(rule.key))
        return analysis[rule.key] === rule.value;
    if (rule.key === 'frameworks') {
        const wanted = String(rule.value).toLowerCase();
        return analysis.stack.frameworks.some((f) => f.name.toLowerCase().includes(wanted));
    }
    if (rule.key === 'languages') {
        const wanted = String(rule.value).toLowerCase();
        return analysis.stack.languages.some((l) => l.name.toLowerCase().includes(wanted));
    }
    if (rule.key === 'contracts')
        return analysis.contracts.some((c) => c.kind === rule.value);
    return false;
}
export function proposeProfile(analysis, profiles) {
    let best = 'custom';
    let bestScore = 0;
    let bestEvidence = [];
    for (const [id, spec] of profiles) {
        let score = 0;
        const evidence = [];
        for (const rule of spec.detection) {
            if (matches(rule, analysis)) {
                score += rule.weight ?? 1;
                evidence.push(`${rule.key} matches ${String(rule.value)}`);
            }
        }
        if (score > bestScore) {
            best = id;
            bestScore = score;
            bestEvidence = evidence;
        }
    }
    return { profile: PROFILE_IDS.includes(best) ? best : 'custom', evidence: bestEvidence };
}

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
export async function recordResults(root, file) {
    const accepted = [];
    const rejected = [];
    let result;
    try {
        result = JSON.parse(readFileSync(file, 'utf8'));
    }
    catch {
        return { accepted, rejected: ['invalid JSON'] };
    }
    const evaluationPath = join(root, 'docs/agents/evals', `${result.skill}.yaml`);
    if (!existsSync(evaluationPath)) {
        rejected.push(`unknown skill: ${result.skill}`);
        return { accepted, rejected };
    }
    const evaluation = parseYaml(readFileSync(evaluationPath, 'utf8'));
    const caseExists = evaluation.cases?.some((entry) => entry.id === result.caseId);
    if (!caseExists)
        rejected.push(`unknown case: ${result.skill}/${result.caseId}`);
    else if (result.outcome === 'pass' && !result.evidence?.trim())
        rejected.push(`pass without evidence: ${result.skill}/${result.caseId}`);
    else
        accepted.push(`${result.skill}/${result.caseId}`);
    if (accepted.length > 0) {
        const dir = join(root, '.agent-setup/evals/results');
        mkdirSync(dir, { recursive: true });
        const target = join(dir, `${result.skill}.json`);
        const existing = existsSync(target) ? JSON.parse(readFileSync(target, 'utf8')) : [];
        writeFileSyncSafe(target, JSON.stringify([...existing, { ...result, at: new Date().toISOString() }], null, 2));
    }
    return { accepted, rejected };
}
function writeFileSyncSafe(path, content) {
    const { writeFileSync } = requireFs();
    writeFileSync(path, content);
}
import { writeFileSync } from 'node:fs';
function requireFs() {
    return { writeFileSync };
}

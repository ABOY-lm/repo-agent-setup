import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Diagnostic } from '../types.ts';

interface Case {
  id: string;
  type: string;
  expect: Record<string, unknown>;
}

interface Evaluation {
  skill: string;
  cases: Case[];
}

const DISCIPLINE = new Set(['verification', 'security-review']);

function error(id: string, message: string): Diagnostic {
  return { id, severity: 'error', message };
}

export async function checkEvals(root: string): Promise<Diagnostic[]> {
  const dir = join(root, 'docs/agents/evals');
  if (!existsSync(dir)) return [error('evals-missing', 'no evaluation cases directory')];
  const diagnostics: Diagnostic[] = [];
  const ids = new Set<string>();

  for (const file of readdirSync(dir).filter((name) => name.endsWith('.yaml'))) {
    let evaluation: Evaluation;
    try {
      evaluation = parseYaml(readFileSync(join(dir, file), 'utf8')) as Evaluation;
    } catch {
      diagnostics.push(error('eval-invalid', `invalid YAML in ${file}`));
      continue;
    }
    if (!evaluation.skill || !Array.isArray(evaluation.cases)) {
      diagnostics.push(error('eval-invalid', `bad evaluation shape in ${file}`));
      continue;
    }
    if (ids.has(evaluation.skill)) diagnostics.push(error('eval-duplicate-skill', `duplicate evaluation for ${evaluation.skill}`));
    ids.add(evaluation.skill);
    if (!existsSync(join(root, '.agents/skills', evaluation.skill))) {
      diagnostics.push(error('eval-unknown-skill', `evaluation for unknown skill ${evaluation.skill}`));
    }
    const caseIds = new Set<string>();
    for (const entry of evaluation.cases) {
      if (caseIds.has(entry.id)) diagnostics.push(error('eval-duplicate-case', `duplicate case ${entry.id} in ${file}`));
      caseIds.add(entry.id);
      if (!['trigger', 'retrieval', 'application', 'pressure'].includes(entry.type))
        diagnostics.push(error('eval-invalid-case', `unknown case type ${entry.type} in ${file}`));
      if (!entry.expect || typeof entry.expect !== 'object')
        diagnostics.push(error('eval-invalid-case', `case ${entry.id} has no expectations`));
      if (entry.type === 'trigger' && entry.expect?.skill !== evaluation.skill)
        diagnostics.push(error('eval-trigger-mismatch', `trigger case ${entry.id} expects the wrong skill`));
    }
    if (!caseIds.has('trigger-1')) diagnostics.push(error('eval-missing-trigger', `${evaluation.skill} has no trigger case`));
    if (!caseIds.has('application-1')) diagnostics.push(error('eval-missing-application', `${evaluation.skill} has no application case`));
    if (DISCIPLINE.has(evaluation.skill) && !caseIds.has('pressure-1'))
      diagnostics.push(error('eval-missing-pressure', `${evaluation.skill} has no pressure case`));
  }
  return diagnostics;
}

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkEvals } from './check.ts';
import { recordResults } from './record.ts';
import { scoreTrigger } from './trigger-score.ts';

export { checkEvals, recordResults, scoreTrigger };

export function writeRunBrief(root: string): string {
  const rel = '.agent-setup/evals/brief.md';
  const abs = join(root, rel);
  mkdirSync(join(root, '.agent-setup/evals'), { recursive: true });
  const content = [
    '# Evaluation run brief',
    '',
    'Application and pressure cases need a client agent; the CLI does not run them.',
    'For each case in `docs/agents/evals/`, apply the named skill to its prompt,',
    'record the observed behavior, then write a JSON result file and call',
    '`repo-agent-setup eval <repo> --record <file>`. A pass needs evidence.',
  ].join('\n');
  writeFileSync(abs, `${content}\n`);
  return rel;
}

export function resultsFor(root: string, skill: string): unknown[] {
  const file = join(root, '.agent-setup/evals/results', `${skill}.json`);
  if (!existsSync(file)) return [];
  return JSON.parse(readFileSync(file, 'utf8')) as unknown[];
}

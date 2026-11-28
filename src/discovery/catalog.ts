import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { evaluate } from './expr.ts';
import type { ProfileId, Question } from '../types.ts';

const CATALOG_PATH = fileURLToPath(new URL('./catalog.yaml', import.meta.url));

export async function loadCatalog(): Promise<Question[]> {
  return parse(readFileSync(CATALOG_PATH, 'utf8')) as Question[];
}

export interface ApplicableContext {
  profile: ProfileId;
  facts?: Record<string, unknown>;
}

export function applicableQuestions(catalog: Question[], context: ApplicableContext): Question[] {
  const facts = context.facts ?? {};
  return catalog.filter((question) => {
    const profiles = question.profiles as readonly string[];
    if (!profiles.includes('all') && !profiles.includes(context.profile)) return false;
    if (question.when && !evaluate(question.when, { ...facts, profile: context.profile })) return false;
    if (question.answeredBy && Object.prototype.hasOwnProperty.call(facts, question.answeredBy)) return false;
    return true;
  });
}

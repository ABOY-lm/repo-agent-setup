import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { analyze, writeAnalysisReport } from '../analysis/index.ts';
import { writeAtomic } from '../core/fs-ops.ts';
import { loadProfiles, proposeProfile } from '../profiles/index.ts';
import type { AnalysisResult, AnswerRecord, ClientId, DiscoveryState, ProfileId, ProjectProfile, ProvenanceKind, Question } from '../types.ts';
import { buildBrief } from './brief.ts';
import { applicableQuestions, loadCatalog } from './catalog.ts';
import { computeConfidence } from './confidence.ts';
import { coerceAnswer } from './validate-answer.ts';

const DIR = '.agent-setup';
const STATE_FILE = `${DIR}/discovery-state.json`;
const PROFILE_FILE = `${DIR}/project-profile.yaml`;
const LOG_FILE = `${DIR}/interview.log.jsonl`;

export function emptyState(): DiscoveryState {
  return {
    profile: 'custom',
    clients: { primary: 'opencode', optional: [] },
    answers: {},
    openQuestions: [],
    confidence: 0,
    contradictions: [],
  };
}

export async function loadDiscovery(root: string): Promise<DiscoveryState | null> {
  const abs = join(root, STATE_FILE);
  if (!existsSync(abs)) return null;
  return JSON.parse(readFileSync(abs, 'utf8')) as DiscoveryState;
}

function factsOf(analysis: AnalysisResult): Record<string, unknown> {
  const facts: Record<string, unknown> = {};
  for (const fact of analysis.facts) facts[fact.key] = fact.value ?? fact.statement;
  return facts;
}

function setDotted(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let cursor = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i] as string;
    if (!cursor[part] || typeof cursor[part] !== 'object') cursor[part] = {};
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts.at(-1) as string] = value;
}

async function buildProfile(root: string, state: DiscoveryState, analysis: AnalysisResult): Promise<ProjectProfile> {
  const abs = join(root, PROFILE_FILE);
  const profile = existsSync(abs) ? parseYaml(readFileSync(abs, 'utf8')) as ProjectProfile : {};
  profile.schemaVersion = 1;
  profile.setupVersion = '0.1.0';
  profile.target = { name: analysis.target.name, root: '.', vcs: analysis.target.vcs, commit: analysis.target.commit };
  profile.profile = state.profile;
  profile.clients = state.clients;
  profile.provenance = profile.provenance ?? {};
  profile.confidence = { overall: state.confidence, answered: Object.keys(state.answers).length, contradictions: state.contradictions.length, required: state.openQuestions.length + Object.keys(state.answers).length };

  const catalog = await loadCatalog();
  for (const answer of Object.values(state.answers)) {
    const question = catalog.find((q) => q.id === answer.id);
    const path = question?.answeredBy ?? answer.id;
    setDotted(profile as unknown as Record<string, unknown>, path, answer.value);
    profile.provenance[path] = answer.id;
  }
  return profile;
}

export async function saveDiscovery(root: string, state: DiscoveryState, analysis: AnalysisResult): Promise<void> {
  mkdirSync(join(root, DIR), { recursive: true });
  await writeAtomic(join(root, STATE_FILE), `${JSON.stringify(state, null, 2)}\n`);
  const profile = await buildProfile(root, state, analysis);
  await writeAtomic(join(root, PROFILE_FILE), stringifyYaml(profile, { lineWidth: 120 }));
}

export async function writeDiscoveryDocs(root: string, state: DiscoveryState, analysis: AnalysisResult): Promise<void> {
  const questions = await loadCatalog();
  const open = questions.filter((q) => state.openQuestions.includes(q.id));
  const answers = Object.values(state.answers);
  const line = (id: string, value: unknown, id2 = id): string => `| ${id} | ${JSON.stringify(value)} | ${id2} |`;
  const docs: Record<string, string> = {
    'facts.md': [
      '# Facts', '', '| id | statement | evidence |', '|---|---|---|',
      ...analysis.facts.map((f) => `| ${f.id} | ${f.statement} | ${f.evidence.map((e) => e.line ? `${e.path}:${e.line}` : e.path).join(', ')} |`), '',
    ].join('\n'),
    'assumptions.md': [
      '# Assumptions', '', '| id | value | answer id |', '|---|---|---|',
      ...answers.filter((a) => a.kind === 'assumption').map((a) => line(a.id, a.value)), '',
    ].join('\n'),
    'decisions.md': [
      '# Decisions', '', '| id | value | answer id | rationale |', '|---|---|---|---|',
      ...answers.filter((a) => a.kind === 'decision').map((a) => `| ${a.id} | ${JSON.stringify(a.value)} | ${a.id} | ${a.rationale} |`), '',
    ].join('\n'),
    'open-questions.md': [
      '# Open Questions', '',
      ...open.map((q) => `- **${q.id}** (${q.section}) ${q.prompt} — ${q.why}`), '',
    ].join('\n'),
    'discovery-brief.md': `${buildBrief(analysis, state, questions)}\n`,
  };
  mkdirSync(join(root, DIR), { recursive: true });
  for (const [name, content] of Object.entries(docs)) await writeAtomic(join(root, DIR, name), content);
}

export interface AnswerOptions {
  rationale?: string;
  kind?: ProvenanceKind;
  at?: string;
}

export async function recordAnswer(
  root: string,
  analysis: AnalysisResult,
  question: Question,
  raw: string,
  options: AnswerOptions = {},
): Promise<{ state: DiscoveryState; rejected?: string[] }> {
  const coercion = coerceAnswer(raw, question.value, root);
  const current = (await loadDiscovery(root)) ?? emptyState();
  if (coercion.error) return { state: current, rejected: [coercion.error] };

  if (Object.keys(current.answers).length === 0) {
    current.profile = proposeProfile(analysis, await loadProfiles()).profile;
  }
  const record: AnswerRecord = {
    id: question.id,
    value: coercion.value,
    kind: options.kind ?? question.kind,
    rationale: options.rationale ?? '',
    at: options.at ?? new Date().toISOString(),
  };
  current.answers[question.id] = record;
  if (question.id === 'C-01') current.clients.primary = coercion.value as ClientId;

  const questions = applicableQuestions(await loadCatalog(), { profile: current.profile, facts: factsOf(analysis) });
  current.contradictions = analysis.contradictions.map((c) => c.id);
  const { overall, missing } = computeConfidence(questions, current);
  current.confidence = overall;
  current.openQuestions = missing;

  await saveDiscovery(root, current, analysis);
  mkdirSync(join(root, DIR), { recursive: true });
  appendFileSync(join(root, LOG_FILE), `${JSON.stringify(record)}\n`);
  await writeDiscoveryDocs(root, current, analysis);
  return { state: current };
}

export async function runDiscover(root: string, _options: { json?: boolean } = {}): Promise<DiscoveryState> {
  const analysis = await analyze(root);
  await writeAnalysisReport(root, analysis);
  const state = (await loadDiscovery(root)) ?? emptyState();
  if (Object.keys(state.answers).length === 0) state.profile = proposeProfile(analysis, await loadProfiles()).profile;
  state.contradictions = analysis.contradictions.map((c) => c.id);
  const questions = applicableQuestions(await loadCatalog(), { profile: state.profile, facts: factsOf(analysis) });
  const { overall, missing } = computeConfidence(questions, state);
  state.confidence = overall;
  state.openQuestions = missing;
  await saveDiscovery(root, state, analysis);
  await writeDiscoveryDocs(root, state, analysis);
  return state;
}

export function selectedProfile(state: DiscoveryState): ProfileId {
  return state.profile;
}

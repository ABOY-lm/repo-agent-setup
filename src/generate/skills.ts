import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../discovery/expr.ts';
import { render } from '../core/render.ts';
import type { AnalysisResult, Artifact, ProfileId, ProfileSpec, ProjectProfile } from '../types.ts';
import { generateEvalCase, type SkillSelection } from './evals.ts';

export type { SkillSelection } from './evals.ts';

export function assetsDir(): string {
  const source = fileURLToPath(new URL('./skills/', import.meta.url));
  if (existsSync(source)) return source;
  return fileURLToPath(new URL('../../assets/skills/', import.meta.url));
}

const MANDATORY = [
  { id: 'codebase-context', reason: 'required for every project' },
  { id: 'verification', reason: 'required for every project' },
];

export function selectSkills(
  profile: ProjectProfile,
  analysis: AnalysisResult,
  specs: Map<ProfileId, ProfileSpec>,
): SkillSelection[] {
  const selected: SkillSelection[] = MANDATORY.map((entry) => ({ ...entry, source: 'builtin' as const }));
  const scope: Record<string, unknown> = {
    ...(profile as unknown as Record<string, unknown>),
    profile: profile.profile ?? 'custom',
    'architecture.contracts': profile.architecture?.contracts ?? [],
    'security.auth.mechanism': profile.security?.auth?.mechanism ?? '',
    'platforms.requirements.offline': profile.platforms?.requirements?.offline ?? false,
    'development.ci.checks': profile.development?.ci?.checks ?? [],
  };

  for (const spec of specs.values()) {
    for (const option of spec.optionalSkills) {
      if (!evaluate(option.when, scope)) continue;
      if (selected.some((s) => s.id === option.id)) continue;
      selected.push({ id: option.id, source: 'profile', reason: `${spec.id}: ${option.when}` });
    }
  }

  for (const desired of profile.agents?.desiredSkills ?? []) {
    if (typeof desired !== 'string') continue;
    const id = desired.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!id || selected.some((s) => s.id === id)) continue;
    selected.push({ id, source: 'user', reason: 'requested in the agents section' });
  }

  return selected;
}

interface Descriptor {
  trigger: string;
  principle: string;
  whenList: string[];
  notWhenList: string[];
  workflow: string[];
  quick: string[];
  mistakes: string[];
  stops: string[];
  references: string[];
}

function descriptor(id: string, c: { test: string; areas: string[]; contracts: string[]; boundaries: string[]; auth: string }): Descriptor {
  const area = c.areas[0] ?? 'the main module';
  const contract = c.contracts[0] ?? 'the local contract';
  const generic: Descriptor = {
    trigger: `working on ${id.replaceAll('-', ' ')} in ${area}`,
    principle: 'Keep the change in the smallest owning module and prove it with project evidence.',
    whenList: [`The task touches ${area}`, 'A change could cross a package or platform boundary'],
    notWhenList: ['The task is unrelated to this domain', 'The user only wants a general explanation'],
    workflow: [
      `1. Read \`AGENTS.md\` and the current files in ${area}.`,
      `2. Check the declared boundary rules before editing: ${c.boundaries[0] ?? 'no deep imports'}.`,
      `3. Make the smallest change that satisfies the request.`,
      `4. Run \`${c.test}\` and read the output.`,
    ],
    quick: [`canonical check: \`${c.test}\``, `known contract: ${contract}`, `ownership: ${area}`],
    mistakes: ['Inventing a command that is not in the manifest', 'Assuming a file exists without reading it'],
    stops: ['Stop when the change leaves the owning module and ask before crossing a boundary', 'Stop when evidence is missing'],
    references: ['checklist.md'],
  };

  const overrides: Record<string, Partial<Descriptor>> = {
    'codebase-context': {
      trigger: `locating code, choosing a package boundary, or checking ${area} before adding a helper`,
      principle: 'Orient from the current checkout; repository facts override memory.',
      whenList: [`Before editing in ${area}`, 'When a task crosses modules, contracts or platform boundaries'],
      workflow: [
        `1. Read \`AGENTS.md\` and the nearest manifest for ${area}.`,
        `2. Reuse existing public entrypoints; search for a helper before adding one.`,
        `3. Read [architecture.md](references/architecture.md) when crossing a module boundary.`,
        `4. Re-check paths and commands before documenting them.`,
      ],
      quick: [`areas: ${c.areas.join(', ') || area}`, `contracts: ${c.contracts.join(', ') || contract}`, `boundaries: ${c.boundaries.join(', ') || 'none'}`],
      references: ['architecture.md', 'common.md'],
    },
    verification: {
      trigger: `checking a change in ${area}: canonical ${c.test}, CI parity and evidence`,
      principle: 'A check counts only when its output was read; never claim more than was verified.',
      whenList: ['Before handing a change back', 'When a reviewer asks for test evidence'],
      notWhenList: ['The user only wants a plan or an explanation', 'A broad suite was explicitly requested'],
      workflow: [
        `1. Identify the smallest check covering the change.`,
        `2. Run \`${c.test}\` or the focused command; read the output.`,
        `3. Compare with CI: ${c.boundaries[0] ?? 'the declared CI checks'}.`,
        `4. Record evidence and state what was not verified.`,
      ],
      quick: [`canonical: \`${c.test}\``, 'do not run broad suites by default', 'evidence: command output'],
      mistakes: ['Claiming a pass without output', 'Running every test by default', 'Treating a type check as a behavior check'],
      stops: ['Stop if the check fails and report it', 'Stop if required evidence cannot be produced'],
      references: ['checklist.md'],
    },
    'security-review': {
      trigger: `reviewing auth, permissions or sensitive data in ${area} (${c.auth})`,
      principle: 'Treat permissions and destructive actions as security boundaries, not details.',
      whenList: ['A change touches auth, roles, credentials or destructive actions'],
      workflow: [`1. Locate the ownership and permission check near ${area}.`, `2. Verify no credential is written to a file.`, `3. Run \`${c.test}\` with a focused security test.`],
      quick: [`auth: ${c.auth}`, 'no credentials in generated files'],
      references: ['checklist.md'],
    },
  };
  return { ...generic, ...overrides[id] };
}

export function generateSkill(id: string, profile: ProjectProfile, analysis: AnalysisResult, selection: SkillSelection): Artifact[] {
  const template = readFileSync(`${assetsDir()}base.md`, 'utf8');
  const test = profile.development?.commands?.test ?? 'the canonical test command';
  const areas = (profile.architecture?.areas ?? []).map((a) => a.path);
  const contracts = (profile.architecture?.contracts ?? []).map((c) => `${c.path} (${c.kind})`);
  const boundaries = profile.architecture?.dependencyRules ?? [];
  const auth = profile.security?.auth?.mechanism ?? 'none';
  const detail = descriptor(id, { test, areas, contracts, boundaries, auth });
  const nouns = [analysis.target.name, ...areas.slice(0, 2)].join(', ');
  const description = `Use when ${detail.trigger} in ${nouns}`.slice(0, 500);
  const title = id.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');

  const body = render(template, {
    id,
    title,
    description,
    triggers: `${detail.trigger} in ${nouns}`.slice(0, 450),
    principle: detail.principle,
    whenList: detail.whenList,
    notWhenList: detail.notWhenList,
    workflow: detail.workflow,
    quick: detail.quick,
    mistakes: detail.mistakes,
    stops: detail.stops,
    references: detail.references,
  });

  const artifacts: Artifact[] = [{ path: `.agents/skills/${id}/SKILL.md`, kind: 'file', content: body, skillId: id, source: selection.source }];
  for (const reference of detail.references) {
    const content = reference === 'architecture.md'
      ? ['# Architecture', '', ...areas.map((a) => `- ${a}`), '', '## Boundaries', '', ...boundaries.map((b) => `- ${b}`)].join('\n')
      : reference === 'common.md'
        ? ['# Reusable helpers', '', ...(profile.architecture?.pureLogic ?? []).map((p) => `- ${p}`), '', 'Search these before creating a new utility.'].join('\n')
        : ['# Checklist', '', `- canonical command: \`${test}\``, ...contracts.map((c) => `- contract: ${c}`), ...boundaries.map((b) => `- boundary: ${b}`)].join('\n');
    artifacts.push({ path: `.agents/skills/${id}/references/${reference}`, kind: 'file', content: `${content}\n`, skillId: id });
  }
  return artifacts;
}

export { generateEvalCase };

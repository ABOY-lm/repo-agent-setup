import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { analyze } from '../../src/analysis/index.ts';
import { runInstall } from '../../src/install/index.ts';
import { loadProfiles } from '../../src/profiles/index.ts';
import { createFixture, makeAnalysis, type FixtureName } from './fixtures.ts';
import { tempRepo } from './temp.ts';
import type { AnalysisResult, DiscoveryState, ProfileId, ProfileSpec, ProjectProfile } from '../../src/types.ts';

export function profileFor(id: ProfileId): ProjectProfile {
  return {
    schemaVersion: 1,
    setupVersion: '0.1.0',
    profile: id,
    clients: { primary: 'opencode', optional: [] },
    target: { name: 'fixture', root: '.', vcs: 'none', commit: null },
    product: { purpose: 'A fixture project for generated rules.', users: ['maintainers'], nonGoals: ['no runtime changes'] },
    platforms: { kind: id === 'mobile' ? 'mobile' : id === 'library' ? 'library' : 'web' },
    architecture: { areas: [], dependencyRules: ['no deep imports'], contracts: [] },
    security: { auth: { mechanism: 'none' }, sensitiveData: ['tokens'], destructiveActions: ['publish'] },
    development: { commands: { test: 'npm test' }, ci: { checks: ['npm test'] }, evidence: ['test output'] },
    agents: { updateStrategy: 'regenerate with --dry-run' },
    provenance: { profile: 'D-01', 'product.purpose': 'F-01' },
    confidence: { overall: 0.9 },
  };
}

export function webAnalysis(): AnalysisResult {
  return makeAnalysis();
}

function listAppDirs(root: string): { path: string; owner: string; purpose: string; boundary: string }[] {
  const abs = join(root, 'apps');
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ path: `apps/${entry.name}`, owner: entry.name, purpose: `apps/${entry.name} application`, boundary: 'no deep imports' }));
}

function profileForAnalysis(analysis: AnalysisResult): ProjectProfile {
  const id: ProfileId = analysis.published ? 'library'
    : analysis.hasMobileNative ? 'mobile'
      : analysis.hasWorkspaces ? 'monorepo' : 'web';
  const profile = profileFor(id);
  profile.target = { name: analysis.target.name, root: '.', vcs: analysis.target.vcs, commit: analysis.target.commit };
  profile.architecture = {
    ...profile.architecture,
    areas: [
      ...analysis.layout.directories.map((d) => ({ path: d.path, owner: d.path, purpose: `${d.path} implementation`, boundary: 'no deep imports' })),
      ...(analysis.layout.workspaces ?? []).map((w) => ({ path: w.path, owner: w.path.split('/').at(-1) ?? w.path, purpose: `${w.path} package`, boundary: 'no deep imports' })),
      ...listAppDirs(analysis.root),
    ],
    contracts: analysis.contracts.map((c) => ({ name: c.name, path: c.path, kind: c.kind })),
  };
  profile.development = { ...profile.development, commands: { ...analysis.commands } };
  return profile;
}

export async function readyFixture(name: FixtureName): Promise<{
  root: string; profile: ProjectProfile; analysis: AnalysisResult; specs: Map<ProfileId, ProfileSpec>;
}> {
  const root = tempRepo();
  createFixture(name, root);
  const analysis = await analyze(root);
  const specs = await loadProfiles();
  return { root, profile: profileForAnalysis(analysis), analysis, specs };
}

export async function readyRepo(name: FixtureName): Promise<string> {
  const root = tempRepo();
  createFixture(name, root);
  const analysis = await analyze(root);
  const profile = profileForAnalysis(analysis);
  const state: DiscoveryState = {
    profile: profile.profile as ProfileId,
    clients: { primary: 'opencode', optional: [] },
    answers: {},
    openQuestions: [],
    confidence: 0.95,
    contradictions: [],
  };
  mkdirSync(join(root, '.agent-setup'), { recursive: true });
  writeFileSync(join(root, '.agent-setup/discovery-state.json'), `${JSON.stringify(state, null, 2)}\n`);
  writeFileSync(join(root, '.agent-setup/project-profile.yaml'), stringify(profile, { lineWidth: 120 }));
  return root;
}

export async function readyInstalled(client: 'opencode' | 'claude' = 'opencode'): Promise<string> {
  const root = await readyRepo('next');
  await runInstall(root, { profile: 'web', client, yes: true, mcp: false });
  return root;
}

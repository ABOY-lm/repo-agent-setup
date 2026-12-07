import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import { stringify as stringifyYaml } from 'yaml';
import { parse as parseYaml } from 'yaml';
import { analyze } from '../analysis/index.ts';
import { writeAtomic } from '../core/fs-ops.ts';
import { applyPlan, type WriteOp } from '../core/plan.ts';
import { hashFile } from '../core/hash.ts';
import { canonical, readOwnedKeys, setOwnedKeys } from '../core/jsonc.ts';
import { MANAGED_ROOTS } from '../core/paths.ts';
import { loadCatalog } from '../discovery/catalog.ts';
import { loadDiscovery } from '../discovery/state.ts';
import { planArtifacts } from '../generate/index.ts';
import { readManifest, writeManifest } from '../manifest/read-write.ts';


export { readManifest, writeManifest } from '../manifest/read-write.ts';
import { reconcile, type ReconcileEntry } from '../manifest/reconcile.ts';
import { loadProfiles } from '../profiles/index.ts';
import { VERSION } from '../version.ts';
import type { AnalysisResult, Artifact, ClientId, McpEntry, Manifest, ProfileId, ProfileSpec, ProjectProfile } from '../types.ts';

export function enabledMcp(profile: ProjectProfile, specs: Map<ProfileId, ProfileSpec>, allowed: boolean): McpEntry[] {
  if (!allowed) return [];
  const candidates = specs.get(profile.profile ?? 'custom')?.mcpCandidates ?? [];
  const chosen = new Set((profile.agents?.mcp ?? []).filter((entry) => entry.enabled).map((entry) => entry.name));
  return candidates.filter((entry) => chosen.has(entry.name));
}

export interface InstallOptions {
  profile: ProfileId;
  client: ClientId;
  yes?: boolean;
  dryRun?: boolean;
  mcp?: boolean;
  adopt?: boolean;
  force?: boolean;
}

export interface InstallResult {
  status: 'ok' | 'needs-attention';
  changed: string[];
  conflicts: ReconcileEntry[];
  questions: string[];
}

export function skillsFromArtifacts(artifacts: Artifact[], adopted: Iterable<string> = []): Manifest['skills'] {
  const adoptedDirs = new Set(adopted);
  return artifacts
    .filter((artifact) => artifact.path.endsWith('/SKILL.md') && ![...adoptedDirs].some((dir) => artifact.path.startsWith(`${dir}/`)))
    .map((artifact) => ({ id: artifact.skillId as string, path: artifact.path.replace(/\/SKILL\.md$/, ''), source: artifact.source ?? 'generated' }));
}

export function profileFromAnalysis(analysis: AnalysisResult, options: InstallOptions): ProjectProfile {
  const profilePath = join(analysis.root, '.agent-setup/project-profile.yaml');
  const profile: ProjectProfile = existsSync(profilePath)
    ? parseYaml(readFileSync(profilePath, 'utf8')) as ProjectProfile
    : {};
  profile.schemaVersion = 1;
  profile.setupVersion = VERSION;
  profile.target ??= { name: analysis.target.name, root: '.', vcs: analysis.target.vcs, commit: analysis.target.commit };
  profile.profile = options.profile;
  profile.clients = { primary: options.client, optional: profile.clients?.optional ?? [] };
  profile.product ??= { purpose: `Repository ${analysis.target.name}.` };
  profile.platforms ??= { kind: options.profile };
  profile.architecture ??= {};
  profile.architecture.areas ??= analysis.layout.directories.map((directory) => ({
    path: directory.path, owner: directory.path, purpose: `${directory.path} implementation`,
  }));
  profile.architecture.contracts ??= analysis.contracts.map((contract) => ({ name: contract.name, path: contract.path, kind: contract.kind }));
  profile.security ??= { auth: { mechanism: analysis.security.auth.mechanism ?? 'none' }, sensitiveData: analysis.security.sensitiveEnvKeys };
  const development = profile.development ?? {};
  development.commands ??= { ...analysis.commands } as Record<string, string>;
  development.ci ??= { checks: Object.keys(analysis.commands) };
  profile.development = development;
  profile.agents ??= { updateStrategy: 'regenerate with --dry-run' };
  profile.provenance ??= { profile: 'C-01' };
  return profile;
}

async function assertComplete(root: string, options: InstallOptions): Promise<string[]> {
  const state = await loadDiscovery(root);
  if (state && state.confidence >= 0.8 && state.openQuestions.length === 0 && state.contradictions.length === 0) return [];
  // A committed profile is authoritative in CI, where discovery state is working data and absent.
  const profilePath = join(root, '.agent-setup/project-profile.yaml');
  if (existsSync(profilePath)) {
    const committed = parseYaml(readFileSync(profilePath, 'utf8')) as ProjectProfile;
    if ((committed.confidence?.overall ?? 0) >= 0.8 && committed.provenance && Object.keys(committed.provenance).length > 0)
      return [];
  }
  const catalog = await loadCatalog();
  const answered = new Set(Object.keys(state?.answers ?? {}));
  const missing = catalog.filter((question) => question.required && !answered.has(question.id)).map((question) => question.id);
  const error = new Error(`--yes requires a complete saved profile; missing: ${missing.join(', ')}`) as Error & { code: number };
  error.code = 3;
  throw error;
}

function resolveWrite(artifact: Artifact, write: WriteOp, root: string, adopt: boolean): { op: WriteOp; adopted: string[] } {
  if (write.kind !== 'write' || artifact.kind !== 'jsonc-key' || artifact.path !== 'opencode.jsonc') return { op: write, adopted: [] };
  const abs = join(root, write.path);
  if (!existsSync(abs)) return { op: write, adopted: [] };
  const existing = readFileSync(abs, 'utf8');
  const desired = parseJsonc(artifact.content) as Record<string, unknown>;
  if (adopt) {
    const owned = readOwnedKeys(existing, Object.keys(desired));
    const kept: Record<string, unknown> = {};
    const adopted: string[] = [];
    for (const [key, value] of Object.entries(desired)) {
      if (key in owned && canonical(owned[key]) !== canonical(value)) adopted.push(key);
      else kept[key] = value;
    }
    if (Object.keys(kept).length === 0) return { op: { ...write, kind: 'remove' }, adopted };
    return { op: { ...write, content: setOwnedKeys(existing, kept).content }, adopted };
  }
  return { op: { ...write, content: setOwnedKeys(existing, desired).content }, adopted: [] };
}

export async function runInstall(root: string, options: InstallOptions): Promise<InstallResult> {
  const analysis = await analyze(root);
  if (options.yes) await assertComplete(root, options);
  const state = await loadDiscovery(root);
  const profile = profileFromAnalysis(analysis, options);
  const profilePath = join(root, '.agent-setup/project-profile.yaml');
  if (!existsSync(profilePath) && !options.dryRun) {
    mkdirSync(join(root, '.agent-setup'), { recursive: true });
    writeAtomic(profilePath, stringifyYaml(profile, { lineWidth: 120 }));
  }
  const specs = await loadProfiles();
  const clients: ClientId[] = [options.client, ...(profile.clients?.optional ?? [])];
  const enabled = enabledMcp(profile, specs, options.mcp !== false);
  const artifacts = await planArtifacts(profile, analysis, { specs, clients, mcp: enabled });
  const manifest = await readManifest(root);
  const result = reconcile(artifacts, manifest, root, { adopt: options.adopt, force: options.force });

  if (result.conflicts.length > 0 && !options.force) {
    return { status: 'needs-attention', changed: [], conflicts: result.conflicts, questions: state?.openQuestions ?? [] };
  }

  if (options.force && !options.dryRun) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    for (const write of result.writes) {
      const abs = join(root, write.path);
      if (!existsSync(abs)) continue;
      const backupPath = join(root, '.agent-setup/backup', stamp, write.path);
      mkdirSync(join(backupPath, '..'), { recursive: true });
      writeAtomic(backupPath, readFileSync(abs, 'utf8'));
    }
  }

  const adoptedKeys: string[] = [];
  const writes = result.writes.map((write) => {
    const artifact = artifacts.find((item) => item.path === write.path);
    if (!artifact) return write;
    const resolved = resolveWrite(artifact, write, root, options.adopt === true);
    adoptedKeys.push(...resolved.adopted.map((key) => `${write.path}:${key}`));
    return resolved.op;
  });
  await applyPlan(root, writes, { dryRun: options.dryRun });

  const adopted = new Set(result.entries.filter((entry) => entry.action === 'adopt').map((entry) => entry.path));
  const skills = skillsFromArtifacts(artifacts, adopted);

  const boundaryHashes: Record<string, string> = {};
  for (const file of ['package.json', 'tsconfig.json', 'pnpm-lock.yaml']) {
    const hash = await hashFile(join(root, file));
    if (hash) boundaryHashes[file] = `sha256:${hash}`;
  }

  const nextManifest: Manifest = {
    schemaVersion: 1,
    setupVersion: VERSION,
    generatedAt: writes.length === 0 && manifest ? manifest.generatedAt : new Date().toISOString(),
    profile: options.profile,
    clients: { primary: options.client, optional: profile.clients?.optional ?? [] },
    target: { name: analysis.target.name, commit: analysis.target.commit },
    files: result.files,
    symlinks: result.symlinks,
    skills,
    mcp: enabled.map((entry) => ({ name: entry.name, type: entry.type, url: entry.url, configPath: 'opencode.jsonc' })),
    validators: { commands: ['node scripts/validate-agent-setup.mjs', 'repo-agent-setup doctor .'] },
    application: { managedRoots: [...MANAGED_ROOTS], boundaryHashes, outsideTouched: [] },
    analysis: { profile: options.profile, confidence: state?.confidence ?? 0 },
  };

  if (!options.dryRun && (writes.length > 0 || !manifest)) await writeManifest(root, nextManifest);
  return { status: 'ok', changed: writes.map((write) => write.path), conflicts: [], questions: state?.openQuestions ?? [] };
}

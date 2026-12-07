import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyze } from '../analysis/index.ts';
import { sha256 } from '../core/hash.ts';
import { applyPlan, type WriteOp } from '../core/plan.ts';
import { profileFromAnalysis, skillsFromArtifacts, type InstallResult } from '../install/index.ts';
import { readManifest, writeManifest } from '../manifest/read-write.ts';
import { reconcile } from '../manifest/reconcile.ts';
import { planArtifacts } from '../generate/index.ts';
import { loadProfiles } from '../profiles/index.ts';
import { VERSION } from '../version.ts';
import type { Artifact, ClientId } from '../types.ts';

export interface UpdateOptions {
  forceTemplates?: Record<string, string>;
  dryRun?: boolean;
  prune?: boolean;
  force?: boolean;
}

export interface UpdateResult extends InstallResult {
  proposals: string[];
  retired: string[];
}

export async function runUpdate(root: string, options: UpdateOptions = {}): Promise<UpdateResult> {
  const manifest = await readManifest(root);
  if (!manifest) throw new Error('no agent setup to update');
  const analysis = await analyze(root);
  const primary = manifest.clients.primary as ClientId;
  const profile = profileFromAnalysis(analysis, { profile: manifest.profile, client: primary, yes: true });
  const specs = await loadProfiles();
  const clients: ClientId[] = [primary, ...(manifest.clients.optional as ClientId[])];
  let artifacts: Artifact[] = await planArtifacts(profile, analysis, { specs, clients, mcp: [] });

  if (options.forceTemplates) {
    artifacts = artifacts.map((artifact) => {
      const override = options.forceTemplates?.[artifact.path];
      return override === undefined ? artifact : { ...artifact, content: override };
    });
  }

  const result = reconcile(artifacts, manifest, root, { force: options.force });
  const writes: WriteOp[] = [...result.writes];
  const proposals: string[] = [];
  for (const conflict of result.conflicts.filter((item) => item.action === 'user-modified')) {
    const artifact = artifacts.find((item) => item.path === conflict.path);
    if (!artifact) continue;
    const proposal = `${conflict.path}.agent-setup-new`;
    writes.push({ kind: 'write', path: proposal, content: artifact.content });
    proposals.push(proposal);
  }

  const planned = new Set(artifacts.map((artifact) => artifact.path));
  const retired: string[] = [];
  for (const file of manifest.files) {
    if (planned.has(file.path)) continue;
    retired.push(file.path);
    const abs = join(root, file.path);
    if (!existsSync(abs)) continue;
    const current = `sha256:${sha256(readFileSync(abs, 'utf8'))}`;
    if (options.prune && current === file.hash) writes.push({ kind: 'remove', path: file.path });
  }

  await applyPlan(root, writes, { dryRun: options.dryRun });

  const plannedSkills = skillsFromArtifacts(artifacts);
  const keptSkills = manifest.skills.filter((skill) =>
    !retired.some((path) => path.startsWith(`${skill.path}/`)) && !plannedSkills.some((entry) => entry.path === skill.path));

  if (!options.dryRun && writes.length > 0) {
    await writeManifest(root, {
      ...manifest,
      generatedAt: new Date().toISOString(),
      setupVersion: VERSION,
      files: result.files.filter((file) => !retired.includes(file.path)),
      skills: [...plannedSkills, ...keptSkills],
    });
  }

  return {
    status: result.conflicts.length > 0 && !options.force ? 'needs-attention' : 'ok',
    changed: result.writes.map((write) => write.path),
    conflicts: result.conflicts,
    questions: [],
    proposals,
    retired,
  };
}

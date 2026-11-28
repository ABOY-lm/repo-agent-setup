import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readBlock, upsertBlock } from '../core/markdown-blocks.ts';
import { sha256 } from '../core/hash.ts';
import type { WriteOp } from '../core/plan.ts';
import type { Artifact, Manifest, ManifestFile } from '../types.ts';

export type ReconcileAction = 'unchanged' | 'update' | 'user-modified' | 'conflict' | 'missing' | 'added' | 'adopt' | 'retired';

export interface ReconcileEntry {
  path: string;
  action: ReconcileAction;
  reason?: string;
  proposalPath?: string;
}

export interface ReconcileResult {
  writes: WriteOp[];
  entries: ReconcileEntry[];
  conflicts: ReconcileEntry[];
  files: ManifestFile[];
  symlinks: Manifest['symlinks'];
}

function managedContent(artifact: Artifact, existing: string | null, _root: string): string {
  if (artifact.kind === 'managed-block') return upsertBlock(existing ?? '', artifact.content).content;
  return artifact.content;
}

function existingText(root: string, path: string): string | null {
  const abs = join(root, path);
  if (!existsSync(abs)) return null;
  try { return readFileSync(abs, 'utf8'); } catch { return null; }
}

export function reconcile(
  artifacts: Artifact[],
  manifest: Manifest | null,
  root: string,
  options: { adopt?: boolean; force?: boolean } = {},
): ReconcileResult {
  const writes: WriteOp[] = [];
  const entries: ReconcileEntry[] = [];
  const conflicts: ReconcileEntry[] = [];
  const files: ManifestFile[] = [];
  const symlinks: Manifest['symlinks'] = [];
  const known = new Map((manifest?.files ?? []).map((file) => [file.path, file]));
  const adoptedDirs = new Set<string>();
  const normalized = (text: string): string => text.replace(/\n+$/, '');

  for (const artifact of artifacts) {
    if ([...adoptedDirs].some((dir) => artifact.path.startsWith(`${dir}/`))) continue;
    if (artifact.kind === 'symlink') {
      const current = existingText(root, artifact.path);
      if (current !== artifact.content) writes.push({ kind: 'symlink', path: artifact.path, target: artifact.content });
      symlinks.push({ path: artifact.path, target: artifact.content, strategy: 'symlink' });
      continue;
    }

    const existing = existingText(root, artifact.path);
    const prior = known.get(artifact.path);
    const skillMatch = artifact.path.match(/^\.agents\/skills\/([^/]+)\/SKILL\.md$/);
    const skillDir = skillMatch ? `.agents/skills/${skillMatch[1]}` : null;
    const foreignSkill = skillDir && existing && !prior && !/BEGIN:repo-agent-setup/.test(existing);

    if (foreignSkill) {
      if (options.adopt) {
        adoptedDirs.add(skillDir);
        entries.push({ path: skillDir, action: 'adopt' });
        continue;
      }
      const conflict = { path: skillDir, action: 'conflict' as const, reason: 'existing user skill with the same id' };
      conflicts.push(conflict);
      entries.push(conflict);
      continue;
    }

    if (prior && existing !== null) {
      const currentHash = `sha256:${sha256(artifact.kind === 'managed-block' ? (readBlock(existing) ?? '') : existing)}`;
      if (currentHash !== prior.hash && !options.force) {
        const conflict = { path: artifact.path, action: 'user-modified' as const, reason: 'changed since install' };
        entries.push(conflict);
        conflicts.push(conflict);
        continue;
      }
      if (prior.hash === `sha256:${sha256(artifact.content)}` && artifact.kind !== 'managed-block') {
        entries.push({ path: artifact.path, action: 'unchanged' });
        files.push(prior);
        continue;
      }
    }

    if (artifact.kind === 'managed-block' && prior && prior.hash === `sha256:${sha256(artifact.content)}`) {
      entries.push({ path: artifact.path, action: 'unchanged' });
      files.push(prior);
      continue;
    }

    const content = managedContent(artifact, existing, root);
    const hash = `sha256:${sha256(artifact.kind === 'managed-block' ? artifact.content : artifact.content)}`;
    writes.push({ kind: 'write', path: artifact.path, content });
    entries.push({ path: artifact.path, action: prior ? 'update' : 'added' });
    files.push({
      path: artifact.path,
      kind: artifact.kind === 'managed-block' ? 'managed-block' : 'file',
      hash,
      template: artifact.path,
      ...(artifact.kind === 'managed-block' ? { blockId: 'repo-agent-setup' } : {}),
    });
  }

  return { writes, entries, conflicts, files, symlinks };
}

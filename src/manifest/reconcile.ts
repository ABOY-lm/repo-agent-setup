import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import { canonical, readOwnedKeys } from '../core/jsonc.ts';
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
  if (artifact.kind === 'managed-block') return upsertBlock(existing ?? '', artifact.content, artifact.path).content;
  return artifact.content;
}

function existingText(root: string, path: string): string | null {
  const abs = join(root, path);
  if (!existsSync(abs)) return null;
  try { return readFileSync(abs, 'utf8'); } catch { return null; }
}

function readLinkSync(abs: string): string | null {
  try { return lstatSync(abs).isSymbolicLink() ? readlinkSync(abs) : null; } catch { return null; }
}

function owned(text: string, keys: string[]): string {
  return canonical(readOwnedKeys(text, keys));
}

// The manifest hash stays the whole generated content so remove can verify it
// byte-for-byte. JSONC conflict detection uses `owned`, the canonical subtree
// the tool owns, so unrelated user keys and comments never create a conflict.
function templateHash(artifact: Artifact): string {
  return `sha256:${sha256(artifact.content)}`;
}

function currentHash(artifact: Artifact, existing: string): string {
  if (artifact.kind === 'managed-block') return `sha256:${sha256(readBlock(existing, artifact.path) ?? '')}`;
  return `sha256:${sha256(existing)}`;
}

function ownedOf(artifact: Artifact, text: string): string | undefined {
  if (artifact.kind !== 'jsonc-key') return undefined;
  return owned(text, Object.keys(parseJsonc(artifact.content) as Record<string, unknown>));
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

  for (const artifact of artifacts) {
    if ([...adoptedDirs].some((dir) => artifact.path.startsWith(`${dir}/`))) continue;
    if (artifact.kind === 'symlink') {
      const abs = join(root, artifact.path);
      const link = readLinkSync(abs);
      const blocking = (link !== null && link !== artifact.content) || (link === null && existsSync(abs));
      if (blocking) {
        if (options.adopt) {
          entries.push({ path: artifact.path, action: 'adopt' });
          continue;
        }
        const conflict = { path: artifact.path, action: 'conflict' as const, reason: 'existing file or symlink at skill link path' };
        conflicts.push(conflict);
        entries.push(conflict);
        continue;
      }
      if (link !== artifact.content) {
        const source = artifact.path.replace(/^\.claude\/skills\//, '.agents/skills/');
        writes.push({ kind: 'symlink', path: artifact.path, target: artifact.content, copyFrom: source });
      }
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
      const modified = artifact.kind === 'jsonc-key'
        ? ownedOf(artifact, existing) !== prior.owned
        : currentHash(artifact, existing) !== prior.hash;
      if (modified && !options.force) {
        const conflict = { path: artifact.path, action: 'user-modified' as const, reason: 'changed since install' };
        entries.push(conflict);
        conflicts.push(conflict);
        continue;
      }
      if (prior.hash === templateHash(artifact) && managedContent(artifact, existing, root) === existing) {
        entries.push({ path: artifact.path, action: 'unchanged' });
        files.push(prior);
        continue;
      }
    }

    const content = managedContent(artifact, existing, root);
    writes.push({ kind: 'write', path: artifact.path, content });
    entries.push({ path: artifact.path, action: prior ? 'update' : 'added' });
    files.push({
      path: artifact.path,
      kind: artifact.kind === 'managed-block' ? 'managed-block' : 'file',
      hash: templateHash(artifact),
      template: artifact.path,
      ...(artifact.kind === 'managed-block' ? { blockId: 'repo-agent-setup' } : {}),
      ...(artifact.kind === 'jsonc-key' ? { owned: ownedOf(artifact, artifact.content) } : {}),
    });
  }

  return { writes, entries, conflicts, files, symlinks };
}

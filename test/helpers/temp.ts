import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

export function tempRepo(prefix = 'ras-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function walk(root: string, dir = ''): string[] {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(root, rel));
    else if (entry.isFile() || entry.isSymbolicLink()) out.push(rel);
  }
  return out;
}

export function changedFiles(root: string): string[] {
  return walk(root).filter((path) => path.startsWith('.agents/') || path.startsWith('.opencode/') || path.startsWith('.claude/') || path.startsWith('docs/agents/') || path === 'AGENTS.md' || path === 'opencode.jsonc' || path === 'CLAUDE.md' || path === '.gitignore' || path === '.agent-setup-manifest.json' || path === '.agent-setup/project-profile.yaml' || path === 'scripts/validate-agent-setup.mjs');
}

export function treeHash(root: string): string {
  const hash = createHash('sha256');
  for (const path of walk(root).sort()) {
    hash.update(path);
    try { hash.update(readFileSync(join(root, path))); } catch { hash.update('<unreadable>'); }
  }
  return hash.digest('hex');
}

export function hashOf(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function json<T = unknown>(text: string): T {
  return JSON.parse(text) as T;
}

export function readManifestText(root: string): string {
  return readFileSync(join(root, '.agent-setup-manifest.json'), 'utf8');
}

export function exists(root: string, rel: string): boolean {
  return existsSync(join(root, rel));
}

export function isFile(root: string, rel: string): boolean {
  const abs = join(root, rel);
  return existsSync(abs) && statSync(abs).isFile();
}

export { relative, join };

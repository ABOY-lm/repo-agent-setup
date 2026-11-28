import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { OutsideManagedRootsError } from './errors.ts';

export const MANAGED_ROOTS: readonly string[] = [
  '**/AGENTS.md',
  'opencode.jsonc',
  'CLAUDE.md',
  '.cursor/rules/repo-agent-setup.mdc',
  '.agents/**',
  '.opencode/**',
  '.claude/**',
  '.codex/**',
  'docs/agents/**',
  'scripts/validate-agent-setup.mjs',
  '.agent-setup-manifest.json',
  '.agent-setup/project-profile.yaml',
  '.gitignore',
  '*.agent-setup-new',
];

function inside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function matches(rel: string, pattern: string): boolean {
  if (pattern.startsWith('*.') && !rel.includes('/')) return rel.endsWith(pattern.slice(1));
  if (pattern.endsWith('/**')) {
    const prefix = pattern.slice(0, -3);
    return rel === prefix || rel.startsWith(`${prefix}/`);
  }
  if (pattern.startsWith('**/')) return rel === pattern.slice(3) || rel.endsWith(`/${pattern.slice(3)}`);
  return rel === pattern;
}

export function assertManagedPath(targetRoot: string, relPath: string): void {
  if (typeof relPath !== 'string' || relPath.length === 0 || isAbsolute(relPath) || /^[A-Za-z]:[\\/]/.test(relPath))
    throw new OutsideManagedRootsError(relPath);

  const rel = normalize(relPath).replace(/^\.\//, '');
  if (rel.startsWith('..') || isAbsolute(rel) || !MANAGED_ROOTS.some((p) => matches(rel, p)))
    throw new OutsideManagedRootsError(relPath);

  const abs = resolve(targetRoot, rel);
  if (!inside(resolve(targetRoot), abs)) throw new OutsideManagedRootsError(relPath);

  if (existsSync(targetRoot)) {
    const realRoot = realpathSync(targetRoot);
    let ancestor = abs;
    while (!existsSync(ancestor) && ancestor !== resolve(targetRoot)) {
      const parent = join(ancestor, '..');
      if (parent === ancestor) break;
      ancestor = parent;
    }
    if (existsSync(ancestor) && !inside(realRoot, realpathSync(ancestor)))
      throw new OutsideManagedRootsError(relPath);
  }
}

export function resolveManaged(targetRoot: string, relPath: string): string {
  assertManagedPath(targetRoot, relPath);
  return join(resolve(targetRoot), normalize(relPath));
}

export function pathSeparator(): string {
  return sep;
}

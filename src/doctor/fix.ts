import { existsSync, mkdirSync, readlinkSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import type { Diagnostic } from '../types.ts';
import { parseManifest } from './checks.ts';

export async function fix(root: string, diagnostics: Diagnostic[]): Promise<string[]> {
  const actions: string[] = [];
  const manifest = parseManifest(root);

  for (const diagnostic of diagnostics.filter((item) => item.fixable)) {
    if (diagnostic.id === 'stale-proposal' && diagnostic.path) {
      const abs = isAbsolute(diagnostic.path) ? diagnostic.path : join(root, diagnostic.path);
      if (existsSync(abs)) { unlinkSync(abs); actions.push(`removed ${diagnostic.path}`); }
      continue;
    }
    if (diagnostic.id === 'symlink-missing' && diagnostic.path) {
      const link = manifest?.symlinks.find((item) => item.path === diagnostic.path);
      if (!link) continue;
      const abs = join(root, link.path);
      try {
        if (existsSync(abs) || isLink(abs)) unlinkSync(abs);
      } catch { /* not present */ }
      mkdirSync(dirname(abs), { recursive: true });
      symlinkSync(link.target, abs);
      actions.push(`restored ${link.path}`);
    }
  }
  return actions;
}

function isLink(abs: string): boolean {
  try { return readlinkSync(abs).length > 0; } catch { return false; }
}

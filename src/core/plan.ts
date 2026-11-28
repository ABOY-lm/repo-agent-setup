import { existsSync, lstatSync, mkdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { BinaryFileError } from './errors.ts';
import { readText, writeAtomic } from './fs-ops.ts';
import { assertManagedPath } from './paths.ts';

export type WriteOp =
  | { kind: 'write'; path: string; content: string }
  | { kind: 'symlink'; path: string; target: string }
  | { kind: 'remove'; path: string };

export interface ApplyResult {
  written: string[];
  linked: string[];
  removed: string[];
}

export async function applyPlan(
  targetRoot: string,
  ops: WriteOp[],
  options: { dryRun?: boolean } = {},
): Promise<ApplyResult> {
  const root = resolve(targetRoot);
  for (const op of ops) assertManagedPath(root, op.path);

  for (const op of ops) {
    if (op.kind !== 'write') continue;
    const abs = join(root, op.path);
    if (existsSync(abs)) {
      const before = await readText(abs);
      if (before === null) throw new BinaryFileError(op.path);
    }
  }

  const result: ApplyResult = { written: [], linked: [], removed: [] };
  const sorted = [...ops].sort((a, b) => a.path.localeCompare(b.path));

  for (const op of sorted) {
    const abs = join(root, op.path);
    result.written.push(...(op.kind === 'write' ? [op.path] : []));
    result.linked.push(...(op.kind === 'symlink' ? [op.path] : []));
    result.removed.push(...(op.kind === 'remove' ? [op.path] : []));
    if (options.dryRun) continue;

    if (op.kind === 'write') await writeAtomic(abs, op.content);
    else if (op.kind === 'symlink') {
      mkdirSync(dirname(abs), { recursive: true });
      if (existsSync(abs) || isLink(abs)) unlinkSync(abs);
      symlinkSync(op.target, abs);
    } else if (existsSync(abs) || isLink(abs)) unlinkSync(abs);
  }

  return result;
}

function isLink(abs: string): boolean {
  try {
    return lstatSync(abs).isSymbolicLink();
  } catch {
    return false;
  }
}

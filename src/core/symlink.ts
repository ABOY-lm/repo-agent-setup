import { cpSync, existsSync, lstatSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs';

export async function ensureSymlink(
  absPath: string,
  target: string,
  options: { fallbackCopyFrom?: string } = {},
): Promise<'symlink' | 'copy'> {
  if (existsSync(absPath) || isLink(absPath)) {
    if (isLink(absPath) && readlinkSync(absPath) === target) return 'symlink';
    if (options.fallbackCopyFrom) {
      cpSync(options.fallbackCopyFrom, absPath, { recursive: true, force: true });
      return 'copy';
    }
    throw new Error(`cannot replace existing path with a symlink: ${absPath}`);
  }
  symlinkSync(target, absPath);
  return 'symlink';
}

export async function readLink(absPath: string): Promise<string | null> {
  if (!isLink(absPath)) return null;
  return readlinkSync(absPath);
}

export async function removeSymlink(absPath: string, expectedTarget: string): Promise<boolean> {
  if (!isLink(absPath) || readlinkSync(absPath) !== expectedTarget) return false;
  unlinkSync(absPath);
  return true;
}

function isLink(absPath: string): boolean {
  try {
    return lstatSync(absPath).isSymbolicLink();
  } catch {
    return false;
  }
}

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { writeAtomic } from '../core/fs-ops.ts';
import type { Manifest } from '../types.ts';

const MANIFEST = '.agent-setup-manifest.json';

export async function readManifest(root: string): Promise<Manifest | null> {
  const abs = join(root, MANIFEST);
  if (!existsSync(abs)) return null;
  return JSON.parse(await import('node:fs').then((fs) => fs.readFileSync(abs, 'utf8'))) as Manifest;
}

export async function writeManifest(root: string, manifest: Manifest): Promise<void> {
  await writeAtomic(join(root, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
}

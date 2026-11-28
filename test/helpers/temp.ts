import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function tempRepo(prefix = 'ras-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

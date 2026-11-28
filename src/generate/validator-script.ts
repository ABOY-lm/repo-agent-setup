import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Artifact } from '../types.ts';

export function generateValidatorScript(): Artifact {
  const path = fileURLToPath(new URL('../templates/validate-agent-setup.mjs', import.meta.url));
  return { path: 'scripts/validate-agent-setup.mjs', kind: 'file', content: readFileSync(path, 'utf8') };
}

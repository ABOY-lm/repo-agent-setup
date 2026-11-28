import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export function generateValidatorScript() {
    const path = fileURLToPath(new URL('../templates/validate-agent-setup.mjs', import.meta.url));
    return { path: 'scripts/validate-agent-setup.mjs', kind: 'file', content: readFileSync(path, 'utf8') };
}

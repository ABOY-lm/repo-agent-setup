import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { writeAtomic } from "../core/fs-ops.js";
const MANIFEST = '.agent-setup-manifest.json';
export async function readManifest(root) {
    const abs = join(root, MANIFEST);
    if (!existsSync(abs))
        return null;
    return JSON.parse(await import('node:fs').then((fs) => fs.readFileSync(abs, 'utf8')));
}
export async function writeManifest(root, manifest) {
    await writeAtomic(join(root, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
}

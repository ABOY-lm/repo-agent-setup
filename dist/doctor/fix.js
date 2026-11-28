import { existsSync, lstatSync, mkdirSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { writeAtomic } from "../core/fs-ops.js";
import { dirname, isAbsolute, join } from 'node:path';
import { parseManifest } from "./checks.js";
export async function fix(root, diagnostics) {
    const actions = [];
    const manifest = parseManifest(root);
    for (const diagnostic of diagnostics.filter((item) => item.fixable)) {
        if (diagnostic.id === 'stale-proposal' && diagnostic.path) {
            const abs = isAbsolute(diagnostic.path) ? diagnostic.path : join(root, diagnostic.path);
            if (existsSync(abs)) {
                unlinkSync(abs);
                actions.push(`removed ${diagnostic.path}`);
            }
            continue;
        }
        if (diagnostic.id === 'symlink-missing' && diagnostic.path) {
            const link = manifest?.symlinks.find((item) => item.path === diagnostic.path);
            if (!link)
                continue;
            const abs = join(root, link.path);
            try {
                if (isLink(abs))
                    rmSync(abs, { force: true });
                else if (existsSync(abs))
                    unlinkSync(abs);
            }
            catch { /* not present */ }
            mkdirSync(dirname(abs), { recursive: true });
            symlinkSync(link.target, abs);
            actions.push(`restored ${link.path}`);
        }
    }
    return actions;
}
function isLink(abs) {
    try {
        return lstatSync(abs).isSymbolicLink();
    }
    catch {
        return false;
    }
}

import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, rmSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from "../core/hash.js";
import { readBlock, removeBlock } from "../core/markdown-blocks.js";
import { assertManagedPath } from "../core/paths.js";
import { readManifest } from "../manifest/read-write.js";
import { writeAtomic } from "../core/fs-ops.js";
export async function runRemove(root, options = {}) {
    const manifest = await readManifest(root);
    const result = { removed: [], kept: [], warnings: [] };
    if (!manifest) {
        result.warnings.push('no manifest found; nothing to remove');
        return result;
    }
    for (const link of [...manifest.symlinks].reverse()) {
        assertManagedPath(root, link.path);
        const abs = join(root, link.path);
        let actual = null;
        try {
            if (lstatSync(abs).isSymbolicLink())
                actual = readlinkSync(abs);
        }
        catch { /* not a link */ }
        if (actual === link.target) {
            if (!options.dryRun)
                unlinkSync(abs);
            result.removed.push(link.path);
        }
        else {
            result.warnings.push(`symlink kept (target differs): ${link.path}`);
            result.kept.push(link.path);
        }
    }
    for (const file of [...manifest.files].sort((a, b) => b.path.localeCompare(a.path))) {
        assertManagedPath(root, file.path);
        const abs = join(root, file.path);
        if (!existsSync(abs))
            continue;
        const text = readFileSync(abs, 'utf8');
        if (file.kind === 'managed-block') {
            if (readBlock(text, file.path) === null)
                continue;
            const restored = removeBlock(text, file.path);
            if (restored.trim().length === 0) {
                if (!options.dryRun)
                    unlinkSync(abs);
                result.removed.push(file.path);
            }
            else if (restored === text) {
                result.kept.push(file.path);
            }
            else {
                if (!options.dryRun)
                    await writeAtomic(abs, restored);
                result.kept.push(file.path);
            }
            continue;
        }
        if (`sha256:${sha256(text)}` === file.hash) {
            if (!options.dryRun)
                unlinkSync(abs);
            result.removed.push(file.path);
        }
        else {
            result.kept.push(file.path);
            result.warnings.push(`kept modified file: ${file.path}`);
        }
    }
    if (options.purgeAnalysis) {
        const dir = join(root, '.agent-setup');
        if (existsSync(dir)) {
            for (const entry of readdirSync(dir)) {
                if (entry === 'project-profile.yaml')
                    continue;
                const abs = join(dir, entry);
                if (options.dryRun)
                    continue;
                rmSync(abs, { recursive: true, force: true });
                result.removed.push(`.agent-setup/${entry}`);
            }
        }
    }
    if (options.purgeProfile) {
        const profile = join(root, '.agent-setup/project-profile.yaml');
        if (existsSync(profile)) {
            if (!options.dryRun)
                unlinkSync(profile);
            result.removed.push('.agent-setup/project-profile.yaml');
        }
    }
    const manifestPath = join(root, '.agent-setup-manifest.json');
    if (existsSync(manifestPath) && !options.dryRun)
        unlinkSync(manifestPath);
    result.removed.push('.agent-setup-manifest.json');
    return result;
}

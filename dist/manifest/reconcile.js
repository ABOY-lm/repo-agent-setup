import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import { canonical, readOwnedKeys } from "../core/jsonc.js";
import { readBlock, upsertBlock } from "../core/markdown-blocks.js";
import { sha256 } from "../core/hash.js";
function managedContent(artifact, existing, _root) {
    if (artifact.kind === 'managed-block')
        return upsertBlock(existing ?? '', artifact.content, artifact.path).content;
    return artifact.content;
}
function existingText(root, path) {
    const abs = join(root, path);
    if (!existsSync(abs))
        return null;
    try {
        return readFileSync(abs, 'utf8');
    }
    catch {
        return null;
    }
}
function readLinkSync(abs) {
    try {
        return lstatSync(abs).isSymbolicLink() ? readlinkSync(abs) : null;
    }
    catch {
        return null;
    }
}
function owned(text, keys) {
    return canonical(readOwnedKeys(text, keys));
}
// The manifest hash stays the whole generated content so remove can verify it
// byte-for-byte. JSONC conflict detection uses `owned`, the canonical subtree
// the tool owns, so unrelated user keys and comments never create a conflict.
function templateHash(artifact) {
    return `sha256:${sha256(artifact.content)}`;
}
function currentHash(artifact, existing) {
    if (artifact.kind === 'managed-block')
        return `sha256:${sha256(readBlock(existing, artifact.path) ?? '')}`;
    return `sha256:${sha256(existing)}`;
}
function ownedOf(artifact, text) {
    if (artifact.kind !== 'jsonc-key')
        return undefined;
    return owned(text, Object.keys(parseJsonc(artifact.content)));
}
export function reconcile(artifacts, manifest, root, options = {}) {
    const writes = [];
    const entries = [];
    const conflicts = [];
    const files = [];
    const symlinks = [];
    const known = new Map((manifest?.files ?? []).map((file) => [file.path, file]));
    const adoptedDirs = new Set();
    for (const artifact of artifacts) {
        if ([...adoptedDirs].some((dir) => artifact.path.startsWith(`${dir}/`)))
            continue;
        if (artifact.kind === 'symlink') {
            const abs = join(root, artifact.path);
            const link = readLinkSync(abs);
            const blocking = (link !== null && link !== artifact.content) || (link === null && existsSync(abs));
            if (blocking) {
                if (options.adopt) {
                    entries.push({ path: artifact.path, action: 'adopt' });
                    continue;
                }
                const conflict = { path: artifact.path, action: 'conflict', reason: 'existing file or symlink at skill link path' };
                conflicts.push(conflict);
                entries.push(conflict);
                continue;
            }
            if (link !== artifact.content) {
                const source = artifact.path.replace(/^\.claude\/skills\//, '.agents/skills/');
                writes.push({ kind: 'symlink', path: artifact.path, target: artifact.content, copyFrom: source });
            }
            symlinks.push({ path: artifact.path, target: artifact.content, strategy: 'symlink' });
            continue;
        }
        const existing = existingText(root, artifact.path);
        const prior = known.get(artifact.path);
        const skillMatch = artifact.path.match(/^\.agents\/skills\/([^/]+)\/SKILL\.md$/);
        const skillDir = skillMatch ? `.agents/skills/${skillMatch[1]}` : null;
        const foreignSkill = skillDir && existing && !prior && !/BEGIN:repo-agent-setup/.test(existing);
        if (foreignSkill) {
            if (options.adopt) {
                adoptedDirs.add(skillDir);
                entries.push({ path: skillDir, action: 'adopt' });
                continue;
            }
            const conflict = { path: skillDir, action: 'conflict', reason: 'existing user skill with the same id' };
            conflicts.push(conflict);
            entries.push(conflict);
            continue;
        }
        if (prior && existing !== null) {
            const modified = artifact.kind === 'jsonc-key'
                ? ownedOf(artifact, existing) !== prior.owned
                : currentHash(artifact, existing) !== prior.hash;
            if (modified && !options.force) {
                const conflict = { path: artifact.path, action: 'user-modified', reason: 'changed since install' };
                entries.push(conflict);
                conflicts.push(conflict);
                continue;
            }
            if (prior.hash === templateHash(artifact) && managedContent(artifact, existing, root) === existing) {
                entries.push({ path: artifact.path, action: 'unchanged' });
                files.push(prior);
                continue;
            }
        }
        const content = managedContent(artifact, existing, root);
        writes.push({ kind: 'write', path: artifact.path, content });
        entries.push({ path: artifact.path, action: prior ? 'update' : 'added' });
        files.push({
            path: artifact.path,
            kind: artifact.kind === 'managed-block' ? 'managed-block' : 'file',
            hash: templateHash(artifact),
            template: artifact.path,
            ...(artifact.kind === 'managed-block' ? { blockId: 'repo-agent-setup' } : {}),
            ...(artifact.kind === 'jsonc-key' ? { owned: ownedOf(artifact, artifact.content) } : {}),
        });
    }
    return { writes, entries, conflicts, files, symlinks };
}

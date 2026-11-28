import { cpSync, existsSync, lstatSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs';
export async function ensureSymlink(absPath, target, options = {}) {
    if (existsSync(absPath) || isLink(absPath)) {
        if (isLink(absPath) && readlinkSync(absPath) === target)
            return 'symlink';
        if (options.fallbackCopyFrom) {
            cpSync(options.fallbackCopyFrom, absPath, { recursive: true, force: true });
            return 'copy';
        }
        throw new Error(`cannot replace existing path with a symlink: ${absPath}`);
    }
    symlinkSync(target, absPath);
    return 'symlink';
}
export async function readLink(absPath) {
    if (!isLink(absPath))
        return null;
    return readlinkSync(absPath);
}
export async function removeSymlink(absPath, expectedTarget) {
    if (!isLink(absPath) || readlinkSync(absPath) !== expectedTarget)
        return false;
    unlinkSync(absPath);
    return true;
}
function isLink(absPath) {
    try {
        return lstatSync(absPath).isSymbolicLink();
    }
    catch {
        return false;
    }
}

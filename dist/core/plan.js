import { existsSync, lstatSync, mkdirSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { BinaryFileError, SecretDetectedError } from "./errors.js";
import { readText, writeAtomic } from "./fs-ops.js";
import { assertManagedPath } from "./paths.js";
import { scanSecrets } from "./secrets.js";
import { ensureSymlink } from "./symlink.js";
export async function applyPlan(targetRoot, ops, options = {}) {
    const root = resolve(targetRoot);
    for (const op of ops)
        assertManagedPath(root, op.path);
    for (const op of ops) {
        if (op.kind !== 'write')
            continue;
        const abs = join(root, op.path);
        const findings = scanSecrets(op.content);
        if (findings.length > 0)
            throw new SecretDetectedError(findings[0].rule, op.path);
        if (existsSync(abs)) {
            const before = await readText(abs);
            if (before === null)
                throw new BinaryFileError(op.path);
        }
    }
    const result = { written: [], linked: [], copied: [], removed: [] };
    const sorted = [...ops].sort((a, b) => a.path.localeCompare(b.path));
    for (const op of sorted) {
        const abs = join(root, op.path);
        result.written.push(...(op.kind === 'write' ? [op.path] : []));
        if (op.kind === 'symlink') {
            if (op.copyFrom)
                result.copied.push(op.path);
            else
                result.linked.push(op.path);
        }
        result.removed.push(...(op.kind === 'remove' ? [op.path] : []));
        if (options.dryRun)
            continue;
        if (op.kind === 'write')
            await writeAtomic(abs, op.content);
        else if (op.kind === 'symlink') {
            mkdirSync(dirname(abs), { recursive: true });
            if (op.copyFrom) {
                const strategy = await ensureSymlink(abs, op.target, { fallbackCopyFrom: join(root, op.copyFrom) });
                if (strategy === 'symlink') {
                    result.copied = result.copied.filter((path) => path !== op.path);
                    result.linked.push(op.path);
                }
            }
            else if (isLink(abs)) {
                if (readlinkSync(abs) !== op.target)
                    unlinkSync(abs);
                else
                    continue;
                symlinkSync(op.target, abs);
            }
            else if (existsSync(abs)) {
                throw new Error(`refusing to replace an existing path with a symlink: ${op.path}`);
            }
            else
                symlinkSync(op.target, abs);
        }
        else if (existsSync(abs) || isLink(abs))
            unlinkSync(abs);
    }
    return result;
}
function isLink(abs) {
    try {
        return lstatSync(abs).isSymbolicLink();
    }
    catch {
        return false;
    }
}

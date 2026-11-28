import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { OutsideManagedRootsError } from "./errors.js";
let tempCounter = 0;
function decode(buffer) {
    if (buffer.includes(0))
        throw new Error('binary file contains NUL');
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
}
export async function readText(abs) {
    if (!existsSync(abs))
        return null;
    return decode(readFileSync(abs));
}
export async function writeAtomic(abs, content) {
    const buffer = Buffer.from(content, 'utf8');
    decode(buffer);
    mkdirSync(dirname(abs), { recursive: true });
    const previousMode = existsSync(abs) ? statSync(abs).mode : undefined;
    const temp = `${abs}.tmp-${process.pid}-${tempCounter++}`;
    writeFileSync(temp, buffer);
    if (previousMode !== undefined)
        chmodSyncSafe(temp, previousMode);
    renameSync(temp, abs);
}
function chmodSyncSafe(path, mode) {
    chmodSync(path, mode & 0o7777);
}
export function assertInsideDirectory(root, abs) {
    if (!abs.startsWith(root))
        throw new OutsideManagedRootsError(abs);
}

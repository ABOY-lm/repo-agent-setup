import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
export function sha256(text) {
    return createHash('sha256').update(text, 'utf8').digest('hex');
}
export async function hashFile(abs) {
    if (!existsSync(abs))
        return null;
    return sha256(readFileSync(abs, 'utf8'));
}

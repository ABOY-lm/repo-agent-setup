import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
const KNOWN_COMMANDS = ['npm', 'pnpm', 'yarn', 'bun', 'node', 'npx', 'python', 'python3', 'pytest', 'go', 'cargo', 'git'];
export function coerceAnswer(raw, spec, root) {
    const text = raw.trim();
    if (!text)
        return { error: 'answer is empty' };
    if (spec.type === 'bool') {
        if (/^(yes|true|1)$/i.test(text))
            return { value: true };
        if (/^(no|false|0)$/i.test(text))
            return { value: false };
        return { error: 'expected yes or no' };
    }
    if (spec.type === 'list') {
        let items;
        if (text.startsWith('[')) {
            try {
                items = JSON.parse(text);
            }
            catch {
                return { error: 'invalid JSON list' };
            }
        }
        else {
            items = text.split(/\n|,(?=\s|$)/).map((part) => part.trim()).filter(Boolean);
        }
        if (spec.min !== undefined && items.length < spec.min)
            return { error: `expected at least ${spec.min} item(s)` };
        if (spec.max !== undefined && items.length > spec.max)
            return { error: `expected at most ${spec.max} items` };
        return { value: items };
    }
    if (spec.type === 'enum') {
        const choice = spec.choices?.find((c) => c.toLowerCase() === text.toLowerCase());
        if (!choice)
            return { error: `expected one of: ${spec.choices?.join(', ') ?? 'a known value'}` };
        return { value: choice };
    }
    if (spec.type === 'path') {
        if (isAbsolute(text))
            return { error: 'path must be relative to the repository' };
        const abs = resolve(root, text);
        if (!abs.startsWith(resolve(root)))
            return { error: `${text} escapes the repository` };
        if (!existsSync(abs))
            return { error: `${text} does not exist in the repository` };
        return { value: text };
    }
    if (spec.type === 'command') {
        const first = text.split(/\s+/)[0] ?? '';
        let declared = KNOWN_COMMANDS.includes(first);
        const pkgPath = join(root, 'package.json');
        if (existsSync(pkgPath)) {
            const scripts = (JSON.parse(readFileSync(pkgPath, 'utf8')).scripts ?? {});
            declared ||= Object.values(scripts).some((script) => text.includes(script)) || Boolean(scripts[first]);
        }
        if (!declared)
            return { error: `command ${text} is not declared by the project` };
        return { value: text };
    }
    if (spec.type === 'url' && !/^https?:\/\//.test(text))
        return { error: 'url must start with http:// or https://' };
    return { value: text };
}

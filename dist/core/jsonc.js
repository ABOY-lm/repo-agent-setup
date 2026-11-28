import { applyEdits, findNodeAtLocation, getNodeValue, modify, parseTree } from 'jsonc-parser';
import { JsoncConflictError } from "./errors.js";
const FORMAT = { insertSpaces: true, tabSize: 2, eol: '\n' };
function stable(value) {
    if (Array.isArray(value))
        return `[${value.map(stable).join(',')}]`;
    if (value && typeof value === 'object') {
        const entries = Object.entries(value).sort(([a], [b]) => a.localeCompare(b));
        return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
    }
    return JSON.stringify(value);
}
export function canonical(value) {
    return stable(value);
}
export function readOwnedKeys(text, keys) {
    const tree = parseTree(text);
    const result = {};
    for (const key of keys) {
        const node = tree ? findNodeAtLocation(tree, key.split('.')) : undefined;
        if (node) {
            const value = getNodeValue(node);
            // jsonc-parser returns null-prototype objects; normalize for ordinary consumers.
            result[key] = value && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value;
        }
    }
    return result;
}
export function setOwnedKeys(text, entries) {
    let current = text.trim().length === 0 ? '{}' : text;
    let content = current;
    for (const [key, value] of Object.entries(entries)) {
        const tree = parseTree(content);
        if (tree === undefined)
            throw new JsoncConflictError(`cannot parse JSONC while setting ${key}`);
        const path = key.split('.');
        const node = findNodeAtLocation(tree, path);
        if (node && canonical(getNodeValue(node)) !== canonical(value))
            throw new JsoncConflictError(`owned key ${key} already has a different value`);
        const edits = modify(content, path, value, { formattingOptions: FORMAT });
        content = applyEdits(content, edits);
    }
    return { content, changed: content !== text };
}

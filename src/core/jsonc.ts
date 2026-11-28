import { applyEdits, findNodeAtLocation, getNodeValue, modify, parseTree } from 'jsonc-parser';
import { JsoncConflictError } from './errors.ts';

const FORMAT = { insertSpaces: true, tabSize: 2, eol: '\n' } as const;

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function canonical(value: unknown): string {
  return stable(value);
}

export function readOwnedKeys(text: string, keys: string[]): Record<string, unknown> {
  const tree = parseTree(text);
  const result: Record<string, unknown> = {};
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

export function setOwnedKeys(text: string, entries: Record<string, unknown>): { content: string; changed: boolean } {
  let current = text.trim().length === 0 ? '{}' : text;
  let content = current;
  for (const [key, value] of Object.entries(entries)) {
    const tree = parseTree(content);
    if (tree === undefined) throw new JsoncConflictError(`cannot parse JSONC while setting ${key}`);
    const path = key.split('.');
    const node = findNodeAtLocation(tree, path);
    if (node && canonical(getNodeValue(node)) !== canonical(value))
      throw new JsoncConflictError(`owned key ${key} already has a different value`);
    const edits = modify(content, path, value, { formattingOptions: FORMAT });
    content = applyEdits(content, edits);
  }
  return { content, changed: content !== text };
}

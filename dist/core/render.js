import { MissingVariableError } from "./errors.js";
const PLACEHOLDER = '\u0000OPENBRACE\u0000';
function lookup(vars, key) {
    if (key === 'this')
        return vars.this;
    if (Object.prototype.hasOwnProperty.call(vars, key))
        return vars[key];
    return key.split('.').reduce((value, part) => {
        if (value && typeof value === 'object')
            return value[part];
        return undefined;
    }, vars);
}
function isTruthy(value) {
    if (Array.isArray(value))
        return value.length > 0;
    if (typeof value === 'string')
        return value.length > 0;
    return Boolean(value);
}
function expandBlock(kind, text, vars) {
    const opening = new RegExp(`\\{\\{#${kind}\\s+([\\w.]+)\\}\\}`);
    let result = text;
    let match = opening.exec(result);
    while (match) {
        const key = match[1];
        const start = match.index;
        const bodyStart = start + match[0].length;
        const closeTag = `{{/${kind}}}`;
        let depth = 1;
        let cursor = bodyStart;
        let close = -1;
        while (cursor < result.length) {
            const nextOpen = result.indexOf(`{{#${kind} `, cursor);
            const nextClose = result.indexOf(closeTag, cursor);
            if (nextClose === -1)
                break;
            if (nextOpen !== -1 && nextOpen < nextClose) {
                depth++;
                cursor = nextOpen + 1;
                continue;
            }
            depth--;
            if (depth === 0) {
                close = nextClose;
                break;
            }
            cursor = nextClose + closeTag.length;
        }
        if (close === -1)
            throw new Error(`unclosed {{#${kind}}} block for ${key}`);
        const body = result.slice(bodyStart, close);
        const value = lookup(vars, key);
        if (value === undefined)
            throw new MissingVariableError(key);
        let replacement = '';
        if (kind === 'if')
            replacement = isTruthy(value) ? render(body, vars) : '';
        else if (Array.isArray(value))
            replacement = value.map((item) => render(body, { ...vars, this: item })).join('');
        else
            replacement = render(body, { ...vars, this: value });
        result = result.slice(0, start) + replacement + result.slice(close + closeTag.length);
        match = opening.exec(result);
    }
    return result;
}
export function render(template, vars) {
    let text = template.replace(/\\\{\{/g, PLACEHOLDER);
    text = expandBlock('each', text, vars);
    text = expandBlock('if', text, vars);
    text = text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_all, key) => {
        const value = lookup(vars, key);
        if (value === undefined)
            throw new MissingVariableError(key);
        if (Array.isArray(value))
            return value.join(', ');
        if (value === null)
            return '';
        return String(value);
    });
    return text.split(PLACEHOLDER).join('{{');
}

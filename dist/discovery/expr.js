// Tiny predicate language for profile/catalog rules. No eval, no dynamic code.
const TOKEN = /\s*(==|!=|&&|\|\||\(|\)|\[|\]|,|'[^']*'|"[^"]*"|[A-Za-z_][\w.-]*|\d+(?:\.\d+)?)/y;
function tokenize(input) {
    const tokens = [];
    let index = 0;
    while (index < input.length) {
        TOKEN.lastIndex = index;
        const match = TOKEN.exec(input);
        if (!match) {
            if (/^\s+$/.test(input.slice(index)))
                break;
            throw new Error(`invalid expression near: ${input.slice(index)}`);
        }
        const raw = match[1];
        index = TOKEN.lastIndex;
        const type = raw === '(' ? 'lparen' : raw === ')' ? 'rparen' : raw === '[' ? 'lbracket'
            : raw === ']' ? 'rbracket' : raw === ',' ? 'comma'
                : ['==', '!=', '&&', '||'].includes(raw) ? 'op'
                    : /^['"]/.test(raw) ? 'string'
                        : /^\d/.test(raw) ? 'number' : 'ident';
        tokens.push({ type, value: type === 'string' ? raw.slice(1, -1) : raw });
    }
    return tokens;
}
class Parser {
    index = 0;
    tokens;
    constructor(tokens) { this.tokens = tokens; }
    peek() { return this.tokens[this.index]; }
    take() { return this.tokens[this.index++]; }
    accept(value) {
        if (this.peek()?.value === value) {
            this.index++;
            return true;
        }
        return false;
    }
    parse() {
        const node = this.parseOr();
        if (this.peek())
            throw new Error(`unexpected token: ${this.peek()?.value}`);
        return node;
    }
    parseOr() {
        let left = this.parseAnd();
        while (this.accept('||'))
            left = { kind: 'or', left, right: this.parseAnd() };
        return left;
    }
    parseAnd() {
        let left = this.parseComparison();
        while (this.accept('&&'))
            left = { kind: 'and', left, right: this.parseComparison() };
        return left;
    }
    parseComparison() {
        const left = this.parseUnary();
        const value = this.peek()?.value;
        if (value === '==' || value === '!=') {
            this.take();
            return { kind: value === '==' ? 'eq' : 'ne', left, right: this.parseUnary() };
        }
        if (value === 'in') {
            this.take();
            return { kind: 'in', left, right: this.parseUnary() };
        }
        if (value === 'not' && this.tokens[this.index + 1]?.value === 'in') {
            this.take();
            this.take();
            return { kind: 'notin', left, right: this.parseUnary() };
        }
        return left;
    }
    parseUnary() {
        if (this.accept('not')) {
            if (this.accept('exists'))
                return { kind: 'not', arg: { kind: 'exists', path: this.expectIdent() } };
            return { kind: 'not', arg: this.parseUnary() };
        }
        if (this.accept('exists'))
            return { kind: 'exists', path: this.expectIdent() };
        return this.parsePrimary();
    }
    expectIdent() {
        const token = this.take();
        if (!token || token.type !== 'ident')
            throw new Error('expected an identifier');
        return token.value;
    }
    parsePrimary() {
        const token = this.take();
        if (!token)
            throw new Error('unexpected end of expression');
        if (token.type === 'lparen') {
            const node = this.parseOr();
            if (!this.accept(')'))
                throw new Error('missing closing parenthesis');
            return node;
        }
        if (token.type === 'lbracket') {
            const items = [];
            while (this.peek() && this.peek()?.type !== 'rbracket') {
                items.push(this.parsePrimary());
                if (!this.accept(','))
                    break;
            }
            if (!this.accept(']'))
                throw new Error('missing closing bracket');
            return { kind: 'array', items };
        }
        if (token.type === 'string')
            return { kind: 'literal', value: token.value };
        if (token.type === 'number')
            return { kind: 'literal', value: Number(token.value) };
        if (token.value === 'true')
            return { kind: 'literal', value: true };
        if (token.value === 'false')
            return { kind: 'literal', value: false };
        return { kind: 'ident', path: token.value };
    }
}
function lookup(scope, path) {
    if (Object.prototype.hasOwnProperty.call(scope, path))
        return scope[path];
    return path.split('.').reduce((value, part) => {
        if (value && typeof value === 'object')
            return value[part];
        return undefined;
    }, scope);
}
function asBool(value) {
    if (Array.isArray(value))
        return value.length > 0;
    return Boolean(value);
}
function equal(a, b) {
    if (a === b)
        return true;
    if (typeof a === 'number' && typeof b === 'string')
        return String(a) === b;
    if (typeof a === 'string' && typeof b === 'number')
        return a === String(b);
    return false;
}
function evaluateNode(node, scope) {
    switch (node.kind) {
        case 'literal': return node.value;
        case 'ident': return lookup(scope, node.path);
        case 'exists': return asBool(lookup(scope, node.path));
        case 'not': return !asBool(evaluateNode(node.arg, scope));
        case 'and': return asBool(evaluateNode(node.left, scope)) && asBool(evaluateNode(node.right, scope));
        case 'or': return asBool(evaluateNode(node.left, scope)) || asBool(evaluateNode(node.right, scope));
        case 'eq': return equal(evaluateNode(node.left, scope), evaluateNode(node.right, scope));
        case 'ne': return !equal(evaluateNode(node.left, scope), evaluateNode(node.right, scope));
        case 'array': return node.items.map((item) => evaluateNode(item, scope));
        case 'in': {
            const right = evaluateNode(node.right, scope);
            return Array.isArray(right) && right.some((item) => equal(evaluateNode(node.left, scope), item));
        }
        case 'notin': {
            const right = evaluateNode(node.right, scope);
            return Array.isArray(right) && !right.some((item) => equal(evaluateNode(node.left, scope), item));
        }
    }
}
export function evaluate(expression, scope = {}) {
    return asBool(evaluateNode(new Parser(tokenize(expression)).parse(), scope));
}

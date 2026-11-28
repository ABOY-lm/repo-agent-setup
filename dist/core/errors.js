export class OutsideManagedRootsError extends Error {
    constructor(path) {
        super(`path is outside the managed roots: ${path}`);
        this.name = 'OutsideManagedRootsError';
    }
}
export class BinaryFileError extends Error {
    constructor(path) {
        super(`refusing to rewrite binary or non-UTF-8 file: ${path}`);
        this.name = 'BinaryFileError';
    }
}
export class SecretDetectedError extends Error {
    constructor(rule, path) {
        super(`secret pattern ${rule} refused before writing ${path}`);
        this.name = 'SecretDetectedError';
    }
}
export class JsoncConflictError extends Error {
    constructor(message) {
        super(message);
        this.name = 'JsoncConflictError';
    }
}
export class DuplicateBlockError extends Error {
    constructor(path) {
        super(`multiple managed blocks found in ${path}`);
        this.name = 'DuplicateBlockError';
    }
}
export class MissingVariableError extends Error {
    constructor(name) {
        super(`missing template variable: ${name}`);
        this.name = 'MissingVariableError';
    }
}
export class TooLongError extends Error {
    constructor(what, limit) {
        super(`${what} exceeds the ${limit}-line limit`);
        this.name = 'TooLongError';
    }
}

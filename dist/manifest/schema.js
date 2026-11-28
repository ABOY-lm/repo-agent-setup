const PROFILES = ['minimal', 'web', 'mobile', 'backend', 'library', 'monorepo', 'custom'];
const CLIENTS = ['opencode', 'claude', 'codex', 'cursor'];
const FILE_KINDS = ['file', 'managed-block', 'jsonc-key'];
const LINK_STRATEGIES = ['symlink', 'copy'];
function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function validateManifest(value) {
    const errors = [];
    if (!isObject(value))
        return { ok: false, errors: ['manifest must be an object'] };
    const v = value;
    if (v.schemaVersion !== 1)
        errors.push('schemaVersion must be 1');
    if (typeof v.setupVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(v.setupVersion))
        errors.push('setupVersion must be a semver string');
    if (typeof v.generatedAt !== 'string' || Number.isNaN(Date.parse(v.generatedAt)))
        errors.push('generatedAt must be an ISO timestamp');
    if (typeof v.profile !== 'string' || !PROFILES.includes(v.profile))
        errors.push('profile must be a known profile id');
    if (!isObject(v.clients))
        errors.push('clients must be an object');
    else {
        if (typeof v.clients.primary !== 'string' || !CLIENTS.includes(v.clients.primary))
            errors.push('clients.primary must be a known client id');
        if (!Array.isArray(v.clients.optional) || !v.clients.optional.every((c) => typeof c === 'string' && CLIENTS.includes(c)))
            errors.push('clients.optional must be an array of known client ids');
    }
    if (!isObject(v.target))
        errors.push('target must be an object');
    else {
        if (typeof v.target.name !== 'string')
            errors.push('target.name must be a string');
        if (typeof v.target.commit !== 'string' && v.target.commit !== null)
            errors.push('target.commit must be a string or null');
    }
    if (!Array.isArray(v.files))
        errors.push('files must be an array');
    else
        v.files.forEach((entry, i) => {
            if (!isObject(entry)) {
                errors.push(`files[${i}] must be an object`);
                return;
            }
            if (typeof entry.path !== 'string')
                errors.push(`files[${i}].path must be a string`);
            if (typeof entry.kind !== 'string' || !FILE_KINDS.includes(entry.kind))
                errors.push(`files[${i}].kind must be one of ${FILE_KINDS.join(', ')}`);
            if (typeof entry.hash !== 'string' || !entry.hash.startsWith('sha256:'))
                errors.push(`files[${i}].hash must be a sha256 digest`);
            if (typeof entry.template !== 'string')
                errors.push(`files[${i}].template must be a string`);
            if (entry.blockId !== undefined && typeof entry.blockId !== 'string')
                errors.push(`files[${i}].blockId must be a string`);
        });
    if (!Array.isArray(v.symlinks))
        errors.push('symlinks must be an array');
    else
        v.symlinks.forEach((entry, i) => {
            if (!isObject(entry)) {
                errors.push(`symlinks[${i}] must be an object`);
                return;
            }
            if (typeof entry.path !== 'string' || typeof entry.target !== 'string')
                errors.push(`symlinks[${i}] needs path and target strings`);
            if (typeof entry.strategy !== 'string' || !LINK_STRATEGIES.includes(entry.strategy))
                errors.push(`symlinks[${i}].strategy must be symlink or copy`);
        });
    if (!Array.isArray(v.skills))
        errors.push('skills must be an array');
    else
        v.skills.forEach((entry, i) => {
            if (!isObject(entry) || ['id', 'path', 'source'].some((k) => typeof entry[k] !== 'string'))
                errors.push(`skills[${i}] needs id, path and source strings`);
        });
    if (!Array.isArray(v.mcp))
        errors.push('mcp must be an array');
    else
        v.mcp.forEach((entry, i) => {
            if (!isObject(entry)) {
                errors.push(`mcp[${i}] must be an object`);
                return;
            }
            if (typeof entry.name !== 'string')
                errors.push(`mcp[${i}].name must be a string`);
            if (entry.type !== 'local' && entry.type !== 'remote')
                errors.push(`mcp[${i}].type must be local or remote`);
            if (typeof entry.configPath !== 'string')
                errors.push(`mcp[${i}].configPath must be a string`);
            if (entry.url !== undefined && typeof entry.url !== 'string')
                errors.push(`mcp[${i}].url must be a string`);
        });
    if (!isObject(v.validators) || !Array.isArray(v.validators.commands) || !v.validators.commands.every((c) => typeof c === 'string'))
        errors.push('validators.commands must be an array of strings');
    if (!isObject(v.application))
        errors.push('application must be an object');
    else {
        if (!Array.isArray(v.application.managedRoots) || !v.application.managedRoots.every((p) => typeof p === 'string'))
            errors.push('application.managedRoots must be an array of strings');
        if (!isObject(v.application.boundaryHashes) || Object.values(v.application.boundaryHashes).some((h) => typeof h !== 'string'))
            errors.push('application.boundaryHashes must map paths to strings');
        if (!Array.isArray(v.application.outsideTouched) || !v.application.outsideTouched.every((p) => typeof p === 'string'))
            errors.push('application.outsideTouched must be an array of strings');
    }
    if (!isObject(v.analysis))
        errors.push('analysis must be an object');
    else {
        if (typeof v.analysis.profile !== 'string' || !PROFILES.includes(v.analysis.profile))
            errors.push('analysis.profile must be a known profile id');
        if (typeof v.analysis.confidence !== 'number' || v.analysis.confidence < 0 || v.analysis.confidence > 1)
            errors.push('analysis.confidence must be a number between 0 and 1');
    }
    return errors.length > 0 ? { ok: false, errors } : { ok: true, value: v };
}

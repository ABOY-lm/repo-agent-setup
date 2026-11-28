import type { ProjectProfile, Result } from './types.ts';

export { validateManifest } from './manifest/schema.ts';

const PROFILES = ['minimal', 'web', 'mobile', 'backend', 'library', 'monorepo', 'custom'];
const CLIENTS = ['opencode', 'claude', 'codex', 'cursor'];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateProfile(value: unknown): Result<ProjectProfile> {
  const errors: string[] = [];
  if (!isObject(value)) return { ok: false, errors: ['profile must be an object'] };

  if (value.schemaVersion !== undefined && value.schemaVersion !== 1)
    errors.push('schemaVersion must be 1');
  if (value.setupVersion !== undefined && (typeof value.setupVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(value.setupVersion)))
    errors.push('setupVersion must be a semver string');
  if (value.profile !== undefined && (typeof value.profile !== 'string' || !PROFILES.includes(value.profile)))
    errors.push('profile must be a known profile id');

  if (value.clients !== undefined) {
    if (!isObject(value.clients)) errors.push('clients must be an object');
    else {
      if (typeof value.clients.primary !== 'string' || !CLIENTS.includes(value.clients.primary))
        errors.push('clients.primary must be a known client id');
      if (!Array.isArray(value.clients.optional) || !value.clients.optional.every((c) => typeof c === 'string' && CLIENTS.includes(c)))
        errors.push('clients.optional must be an array of known client ids');
    }
  }

  if (value.provenance !== undefined) {
    if (!isObject(value.provenance) || Object.values(value.provenance).some((p) => typeof p !== 'string'))
      errors.push('provenance must map dotted paths to answer ids');
  }

  if (value.target !== undefined) {
    if (!isObject(value.target) || typeof value.target.name !== 'string' || typeof value.target.root !== 'string')
      errors.push('target needs name and root strings');
    else if (value.target.vcs !== 'git' && value.target.vcs !== 'none')
      errors.push('target.vcs must be git or none');
  }

  if (value.confidence !== undefined) {
    if (!isObject(value.confidence) || typeof value.confidence.overall !== 'number' || value.confidence.overall < 0 || value.confidence.overall > 1)
      errors.push('confidence.overall must be a number between 0 and 1');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: value as unknown as ProjectProfile };
}

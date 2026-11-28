import type { Diagnostic } from '../types.ts';
import {
  checkManifest, checkMisc, checkPathSafety, checkProposals, checkRequiredFiles,
  checkReviewer, checkSecrets, checkSkills, checkSymlinks, parseManifest,
} from './checks.ts';

export { fix } from './fix.ts';

export interface DoctorOptions {
  json?: boolean;
  deep?: boolean;
}

export async function diagnose(root: string, _options: DoctorOptions = {}): Promise<Diagnostic[]> {
  const manifest = parseManifest(root);
  const checks = [
    checkPathSafety(root),
    ...await checkManifest(root, manifest),
    checkRequiredFiles(root, manifest),
    checkSkills(root, manifest),
    checkReviewer(root),
    checkSecrets(root, manifest),
    checkSymlinks(root, manifest),
    checkMisc(root, manifest),
    checkProposals(root),
  ];
  return checks.flat();
}

export function formatDiagnostics(diagnostics: Diagnostic[], options: { json?: boolean } = {}): string {
  if (options.json) {
    return JSON.stringify({
      status: diagnostics.some((d) => d.severity === 'error') ? 'error' : 'ok',
      errors: diagnostics.filter((d) => d.severity === 'error').length,
      warnings: diagnostics.filter((d) => d.severity === 'warning').length,
      infos: diagnostics.filter((d) => d.severity === 'info').length,
      diagnostics,
    });
  }
  if (diagnostics.length === 0) return 'ok: agent setup is healthy';
  return diagnostics.map((d) => `${d.severity}: ${d.id} — ${d.message}${d.repair ? ` (repair: ${d.repair})` : ''}`).join('\n');
}

import { checkManifest, checkMisc, checkPathSafety, checkProposals, checkRequiredFiles, checkReviewer, checkSecrets, checkSkills, checkSymlinks, parseManifest, } from "./checks.js";
export { fix } from "./fix.js";
export async function diagnose(root, _options = {}) {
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
export function formatDiagnostics(diagnostics, options = {}) {
    if (options.json) {
        return JSON.stringify({
            status: diagnostics.some((d) => d.severity === 'error') ? 'error' : 'ok',
            errors: diagnostics.filter((d) => d.severity === 'error').length,
            warnings: diagnostics.filter((d) => d.severity === 'warning').length,
            infos: diagnostics.filter((d) => d.severity === 'info').length,
            diagnostics,
        });
    }
    if (diagnostics.length === 0)
        return 'ok: agent setup is healthy';
    return diagnostics.map((d) => `${d.severity}: ${d.id} — ${d.message}${d.repair ? ` (repair: ${d.repair})` : ''}`).join('\n');
}

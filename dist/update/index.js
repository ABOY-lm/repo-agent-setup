import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyze } from "../analysis/index.js";
import { sha256 } from "../core/hash.js";
import { applyPlan } from "../core/plan.js";
import { profileFromAnalysis, skillsFromArtifacts } from "../install/index.js";
import { readManifest, writeManifest } from "../manifest/read-write.js";
import { reconcile } from "../manifest/reconcile.js";
import { planArtifacts } from "../generate/index.js";
import { loadProfiles } from "../profiles/index.js";
import { VERSION } from "../version.js";
export async function runUpdate(root, options = {}) {
    const manifest = await readManifest(root);
    if (!manifest)
        throw new Error('no agent setup to update');
    const analysis = await analyze(root);
    const primary = manifest.clients.primary;
    const profile = profileFromAnalysis(analysis, { profile: manifest.profile, client: primary, yes: true });
    const specs = await loadProfiles();
    const clients = [primary, ...manifest.clients.optional];
    let artifacts = await planArtifacts(profile, analysis, { specs, clients, mcp: [] });
    if (options.forceTemplates) {
        artifacts = artifacts.map((artifact) => {
            const override = options.forceTemplates?.[artifact.path];
            return override === undefined ? artifact : { ...artifact, content: override };
        });
    }
    const result = reconcile(artifacts, manifest, root, { force: options.force });
    const writes = [...result.writes];
    const proposals = [];
    for (const conflict of result.conflicts.filter((item) => item.action === 'user-modified')) {
        const artifact = artifacts.find((item) => item.path === conflict.path);
        if (!artifact)
            continue;
        const proposal = `${conflict.path}.agent-setup-new`;
        writes.push({ kind: 'write', path: proposal, content: artifact.content });
        proposals.push(proposal);
    }
    const planned = new Set(artifacts.map((artifact) => artifact.path));
    const retired = [];
    for (const file of manifest.files) {
        if (planned.has(file.path))
            continue;
        retired.push(file.path);
        const abs = join(root, file.path);
        if (!existsSync(abs))
            continue;
        const current = `sha256:${sha256(readFileSync(abs, 'utf8'))}`;
        if (options.prune && current === file.hash)
            writes.push({ kind: 'remove', path: file.path });
    }
    await applyPlan(root, writes, { dryRun: options.dryRun });
    const plannedSkills = skillsFromArtifacts(artifacts);
    const keptSkills = manifest.skills.filter((skill) => !retired.some((path) => path.startsWith(`${skill.path}/`)) && !plannedSkills.some((entry) => entry.path === skill.path));
    if (!options.dryRun && writes.length > 0) {
        await writeManifest(root, {
            ...manifest,
            generatedAt: new Date().toISOString(),
            setupVersion: VERSION,
            files: result.files.filter((file) => !retired.includes(file.path)),
            skills: [...plannedSkills, ...keptSkills],
        });
    }
    return {
        status: result.conflicts.length > 0 && !options.force ? 'needs-attention' : 'ok',
        changed: result.writes.map((write) => write.path),
        conflicts: result.conflicts,
        questions: [],
        proposals,
        retired,
    };
}

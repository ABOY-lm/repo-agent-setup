import { existsSync, readFileSync, readlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import { hashFile } from "../core/hash.js";
import { assertManagedPath } from "../core/paths.js";
import { readBlock } from "../core/markdown-blocks.js";
import { redact, scanSecrets } from "../core/secrets.js";
import { readManifest } from "../manifest/read-write.js";
import { VERSION } from "../version.js";
function read(root, path) {
    const abs = join(root, path);
    if (!existsSync(abs))
        return null;
    try {
        return readFileSync(abs, 'utf8');
    }
    catch {
        return null;
    }
}
function error(id, message, path) {
    return { id, severity: 'error', message, path };
}
function warning(id, message, path, extra = {}) {
    return { id, severity: 'warning', message, path, ...extra };
}
export async function checkManifest(root, manifest) {
    if (!manifest)
        return [error('manifest-missing', 'missing .agent-setup-manifest.json')];
    const out = [];
    if (manifest.schemaVersion !== 1)
        out.push(error('manifest-version', 'unsupported manifest schema version'));
    if (manifest.setupVersion !== VERSION)
        out.push(warning('setup-outdated', `setup version ${manifest.setupVersion} differs from CLI ${VERSION}`, undefined, { repair: 'repo-agent-setup update . --dry-run' }));
    for (const file of manifest.files) {
        try {
            assertManagedPath(root, file.path);
        }
        catch {
            out.push(error('manifest-outside-roots', `manifest entry outside managed roots: ${file.path}`, file.path));
        }
        if (file.kind !== 'managed-block' && !existsSync(join(root, file.path)))
            out.push(warning('manifest-file-missing', `managed file missing: ${file.path}`, file.path, { fixable: true }));
    }
    for (const [path, expected] of Object.entries(manifest.application?.boundaryHashes ?? {})) {
        const actual = await hashFile(join(root, path));
        if (actual && `sha256:${actual}` !== expected)
            out.push(warning('boundary-drift', `${path} changed since install`, path));
    }
    for (const entry of manifest.mcp ?? []) {
        if (entry.type === 'remote' && (!entry.url || !/^https:\/\//.test(entry.url)))
            out.push(error('mcp-invalid-url', `MCP server ${entry.name} needs an absolute https URL`));
    }
    return out;
}
export function checkRequiredFiles(root, manifest) {
    const out = [];
    for (const path of ['AGENTS.md', 'scripts/validate-agent-setup.mjs', '.agent-setup/project-profile.yaml']) {
        if (!existsSync(join(root, path)))
            out.push(error('required-file-missing', `missing required file ${path}`, path));
    }
    const agents = read(root, 'AGENTS.md');
    if (agents && !readBlock(agents, 'AGENTS.md'))
        out.push(error('agents-block-missing', 'AGENTS.md has no managed block', 'AGENTS.md'));
    if ((manifest?.skills.length ?? 0) < 2)
        out.push(error('skills-missing', 'fewer than two managed skills'));
    return out;
}
export function checkSkills(root, manifest) {
    const out = [];
    const ids = new Set();
    for (const skill of manifest?.skills ?? []) {
        if (ids.has(skill.id))
            out.push(error('duplicate-skill-id', `duplicate skill id ${skill.id}`));
        ids.add(skill.id);
        if (!existsSync(join(root, skill.path))) {
            out.push(error('skill-missing', `skill directory missing: ${skill.path}`, skill.path));
            continue;
        }
        const text = read(root, `${skill.path}/SKILL.md`);
        if (!text) {
            out.push(error('skill-missing', `SKILL.md missing: ${skill.path}`, skill.path));
            continue;
        }
        const frontmatter = text.match(/^---\nname: ([a-z0-9-]+)\ndescription: (Use when .+)\n---\n/);
        if (!frontmatter)
            out.push(error('skill-frontmatter', `bad skill frontmatter: ${skill.path}`, skill.path));
        else {
            if (frontmatter[1] !== skill.id)
                out.push(error('skill-id-mismatch', `frontmatter name differs from directory: ${skill.path}`, skill.path));
            if ((frontmatter[2] ?? '').length > 500)
                out.push(error('skill-description-long', `description too long: ${skill.path}`, skill.path));
        }
        for (const match of text.matchAll(/\]\((references\/[^)]+)\)/g)) {
            const ref = match[1];
            if (!existsSync(join(root, skill.path, ref)))
                out.push(error('skill-reference-missing', `missing reference ${ref} in ${skill.path}`, skill.path));
        }
        if (!existsSync(join(root, `docs/agents/evals/${skill.id}.yaml`)))
            out.push(error('skill-eval-missing', `missing evaluation for ${skill.id}`, skill.id));
    }
    return out;
}
export function checkSecrets(root, manifest) {
    const out = [];
    const paths = new Set([...(manifest?.files ?? []).map((file) => file.path), 'AGENTS.md', 'docs/agents/architecture.md', 'docs/agents/verification.md', 'docs/agents/setup.md']);
    for (const path of paths) {
        const text = read(root, path);
        if (!text)
            continue;
        if (scanSecrets(text).length > 0)
            out.push(error('secret-detected', `secret pattern in ${path}: ${redact(text).slice(0, 80)}`, path));
    }
    return out;
}
export function checkSymlinks(root, manifest) {
    const out = [];
    for (const link of manifest?.symlinks ?? []) {
        const abs = join(root, link.path);
        let actual = null;
        try {
            actual = readlinkSync(abs);
        }
        catch { /* not a link */ }
        if (actual === null) {
            if (existsSync(abs))
                out.push(error('symlink-not-a-link', `expected a symlink at ${link.path}`, link.path));
            else
                out.push(warning('symlink-missing', `missing symlink ${link.path}`, link.path, { fixable: true, repair: link.target }));
            continue;
        }
        if (actual !== link.target)
            out.push(error('symlink-target-mismatch', `symlink ${link.path} points at ${actual}, expected ${link.target}`, link.path));
    }
    return out;
}
export function checkReviewer(root) {
    const out = [];
    const opencode = read(root, '.opencode/agents/reviewer.md');
    if (opencode) {
        if (!/action: edit[\s\S]*?effect: deny/.test(opencode))
            out.push(error('reviewer-writable', 'opencode reviewer can edit files'));
        if (!/action: shell[\s\S]*?effect: deny/.test(opencode))
            out.push(error('reviewer-shell', 'opencode reviewer can run shell commands'));
    }
    const claude = read(root, '.claude/agents/reviewer.md');
    if (claude && /tools:[\s\S]*Write|tools:[\s\S]*Edit/.test(claude))
        out.push(error('reviewer-writable', 'claude reviewer can write files'));
    return out;
}
export function checkMisc(root, manifest) {
    const out = [];
    const ignore = read(root, '.gitignore') ?? '';
    if (!ignore.includes('.agent-setup/*') || !ignore.includes('!.agent-setup/project-profile.yaml'))
        out.push(warning('gitignore-incomplete', 'gitignore lacks the .agent-setup block', '.gitignore', { fixable: true }));
    const config = read(root, 'opencode.jsonc');
    if (config) {
        try {
            const parsed = parseJsonc(config);
            if (parsed.mcp && typeof parsed.mcp !== 'object')
                out.push(error('mcp-invalid', 'mcp config must be an object'));
        }
        catch {
            out.push(error('jsonc-invalid', 'opencode.jsonc is not valid JSONC'));
        }
    }
    const state = read(root, '.agent-setup/discovery-state.json');
    if (state) {
        try {
            const parsed = JSON.parse(state);
            if (parsed.confidence < 0.8 || parsed.openQuestions.length > 0)
                out.push(warning('profile-incomplete', 'discovery confidence below 0.8 or open questions remain'));
        }
        catch {
            out.push(warning('profile-invalid', 'discovery state is not valid JSON'));
        }
    }
    if (!manifest)
        return out;
    for (const skill of manifest.skills) {
        if (existsSync(join(root, `${skill.path}/SKILL.md`))) {
            const text = read(root, `${skill.path}/SKILL.md`) ?? '';
            if (text.includes('[redacted]'))
                out.push(warning('redacted-content', `redacted content in ${skill.path}`, skill.path));
        }
    }
    return out;
}
export function checkProposals(root) {
    const out = [];
    const walk = (dir) => {
        if (!existsSync(dir))
            return;
        for (const entry of readdirSafe(dir)) {
            const abs = join(dir, entry);
            if (entry.endsWith('.agent-setup-new'))
                out.push(warning('stale-proposal', `stale proposal ${abs}`, abs, { fixable: true }));
            else if (isDir(abs) && !entry.startsWith('.git'))
                walk(abs);
        }
    };
    walk(root);
    return out;
}
import { readdirSync as readdirSafe, statSync as statSafe, realpathSync } from 'node:fs';
function isDir(abs) {
    try {
        return statSafe(abs).isDirectory() && !realpathSync(abs).includes('node_modules');
    }
    catch {
        return false;
    }
}
export function checkPathSafety(root) {
    const out = [];
    try {
        resolve(root);
    }
    catch {
        out.push(error('invalid-root', 'invalid target root'));
    }
    return out;
}
export function parseManifest(root) {
    const text = read(root, '.agent-setup-manifest.json');
    if (!text)
        return null;
    try {
        const result = validateManifestSafe(JSON.parse(text));
        return result;
    }
    catch {
        return null;
    }
}
function validateManifestSafe(value) {
    if (!value || typeof value !== 'object')
        return null;
    const candidate = value;
    return candidate.schemaVersion === 1 && Array.isArray(candidate.skills) && Array.isArray(candidate.files) ? candidate : null;
}

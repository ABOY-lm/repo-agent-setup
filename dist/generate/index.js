import { generateAgentsMd } from "./agents-md.js";
import { generateDocs, generateNestedInstructions } from "./docs.js";
import { generateSkill, selectSkills } from "./skills.js";
import { generateEvalCase } from "./evals.js";
import { generateAdapter } from "./adapters/index.js";
import { generateValidatorScript } from "./validator-script.js";
import { generateMcpFallback } from "./mcp.js";
export async function planArtifacts(profile, analysis, options = {}) {
    const artifacts = [
        { path: 'AGENTS.md', kind: 'managed-block', content: generateAgentsMd(profile, analysis), blockId: 'repo-agent-setup' },
        ...generateNestedInstructions(profile, analysis),
    ];
    const specs = options.specs ?? new Map();
    const selections = selectSkills(profile, analysis, specs);
    for (const selection of selections) {
        artifacts.push(...generateSkill(selection.id, profile, analysis, selection));
        const evaluation = generateEvalCase(selection, profile);
        artifacts.push({ path: evaluation.path, kind: 'file', content: evaluation.content });
    }
    const docs = generateDocs(profile, analysis);
    const fallback = generateMcpFallback(options.mcp ?? []);
    for (const doc of docs) {
        artifacts.push(doc.path === 'docs/agents/setup.md' ? { ...doc, content: `${doc.content}\n${fallback}\n` } : doc);
    }
    artifacts.push(generateValidatorScript());
    const clients = options.clients ?? [profile.clients?.primary ?? 'opencode'];
    for (const client of clients) {
        artifacts.push(...generateAdapter(client, {
            profile,
            skills: selections.map((selection) => selection.id),
            clients,
            mcp: options.mcp ?? [],
        }));
    }
    artifacts.push({
        path: '.gitignore',
        kind: 'managed-block',
        content: '.agent-setup/*\n!.agent-setup/project-profile.yaml',
        blockId: 'repo-agent-setup',
    });
    return artifacts;
}

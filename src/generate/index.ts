import type { AnalysisResult, Artifact, ClientId, McpEntry, ProfileId, ProfileSpec, ProjectProfile } from '../types.ts';
import { generateAgentsMd } from './agents-md.ts';
import { generateDocs, generateNestedInstructions } from './docs.ts';
import { generateSkill, selectSkills } from './skills.ts';
import { generateEvalCase } from './evals.ts';
import { generateAdapter } from './adapters/index.ts';
import { generateValidatorScript } from './validator-script.ts';
import { generateMcpFallback } from './mcp.ts';

export interface PlanOptions {
  specs?: Map<ProfileId, ProfileSpec>;
  clients?: ClientId[];
  mcp?: McpEntry[];
}

export async function planArtifacts(profile: ProjectProfile, analysis: AnalysisResult, options: PlanOptions = {}): Promise<Artifact[]> {
  const artifacts: Artifact[] = [
    { path: 'AGENTS.md', kind: 'managed-block', content: generateAgentsMd(profile, analysis), blockId: 'repo-agent-setup' },
    ...generateNestedInstructions(profile, analysis),
  ];

  const specs = options.specs ?? new Map<ProfileId, ProfileSpec>();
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
  const clients: ClientId[] = options.clients ?? [profile.clients?.primary ?? 'opencode'];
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

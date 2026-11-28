import type { AnalysisResult } from '../../src/types.ts';

export function makeAnalysis(partial: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    root: '',
    target: { name: 'fixture', vcs: 'none', commit: null },
    stack: { languages: [], frameworks: [], packageManagers: [], runtimes: {}, lockfiles: [] },
    layout: { directories: [], entrypoints: [], platformBoundaries: [], generated: [], ignored: [] },
    commands: {},
    contracts: [],
    security: { auth: { mechanism: null, provider: null }, roles: [], riskyMutations: [], sensitiveEnvKeys: [] },
    existing: { agentsMd: false, claudeMd: false, skills: [], commands: [], agents: [], mcp: [], superpowers: false },
    contradictions: [],
    risks: [],
    facts: [],
    ignored: [],
    generatedFiles: [],
    hasWorkspaces: false,
    hasMobileNative: false,
    hasServer: false,
    published: false,
    empty: false,
    ...partial,
  };
}

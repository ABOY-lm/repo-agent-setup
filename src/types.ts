// Shared domain types. Keep syntax erasable: Node strips types without a transform.

export type ProfileId = 'minimal' | 'web' | 'mobile' | 'backend' | 'library' | 'monorepo' | 'custom';
export type ClientId = 'opencode' | 'claude' | 'codex' | 'cursor';
export type ProvenanceKind = 'fact' | 'assumption' | 'decision';
export type Section = 'product' | 'platforms' | 'architecture' | 'security' | 'development' | 'agents';

export interface Evidence {
  path: string;
  line?: number;
  note?: string;
}

export interface Fact {
  id: string;
  key: string;
  value: unknown;
  statement: string;
  evidence: Evidence[];
  confidence: number;
}

export interface AnswerRecord {
  id: string;
  value: unknown;
  kind: ProvenanceKind;
  rationale: string;
  at: string;
  evidence?: string;
}

export type ValueType = 'string' | 'text' | 'list' | 'bool' | 'enum' | 'path' | 'command' | 'url';

export interface ValueSpec {
  type: ValueType;
  item?: ValueType;
  min?: number;
  max?: number;
  choices?: string[];
}

export interface Question {
  id: string;
  section: Section | 'client';
  kind: ProvenanceKind;
  prompt: string;
  why: string;
  value: ValueSpec;
  required: boolean;
  weight: number;
  profiles: ProfileId[];
  when?: string;
  answeredBy?: string;
  validate?: string[];
  followUps?: { when: string; prompt: string }[];
}

export interface DiscoveryState {
  profile: ProfileId;
  clients: { primary: ClientId; optional: ClientId[] };
  answers: Record<string, AnswerRecord>;
  openQuestions: string[];
  confidence: number;
  contradictions: string[];
}

export interface ProjectProfile {
  schemaVersion?: number;
  setupVersion?: string;
  target?: { name: string; root: string; vcs: 'git' | 'none'; commit: string | null };
  profile?: ProfileId;
  clients?: { primary: ClientId; optional: ClientId[] };
  product?: {
    purpose?: string;
    users?: string[];
    criticalFlows?: string[];
    release?: string;
    nonGoals?: string[];
    successCriteria?: string[];
    risks?: string[];
  };
  platforms?: {
    kind?: string;
    os?: string[];
    minVersions?: Record<string, string>;
    requirements?: { offline?: boolean; realtime?: boolean; camera?: boolean; push?: boolean; hardware?: string[] };
    mandatoryTech?: string[];
    prohibitedTech?: string[];
  };
  architecture?: {
    areas?: { path: string; owner: string; purpose: string; boundary?: string }[];
    layers?: string[];
    dependencyRules?: string[];
    contracts?: { name: string; path: string; kind: string }[];
    data?: { database?: string; migrations?: string; model?: string };
    platformCoupling?: string[];
    pureLogic?: string[];
  };
  security?: {
    auth?: { mechanism?: string; provider?: string; sessions?: string };
    roles?: string[];
    sensitiveData?: string[];
    credentialStorage?: string;
    destructiveActions?: string[];
    idempotency?: string;
    privacy?: string;
  };
  development?: {
    commands?: Record<string, string>;
    ci?: { provider?: string; checks?: string[]; matrix?: string[] };
    evidence?: string[];
    contribution?: { workflow?: string; branches?: string; reviews?: string; docs?: string };
    release?: string;
  };
  agents?: {
    existing?: Record<string, unknown>;
    desiredSkills?: unknown[];
    mcp?: { name: string; reason: string; enabled?: boolean }[];
    reviewer?: { enabled?: boolean; focus?: string[] };
    updateStrategy?: string;
  };
  provenance?: Record<string, string>;
  confidence?: { overall?: number; answered?: number; required?: number; contradictions?: number };
}

export interface StackFacts {
  languages: { name: string; version?: string }[];
  frameworks: { name: string; evidence: Evidence[] }[];
  packageManagers: string[];
  runtimes: Record<string, string>;
  lockfiles: string[];
}

export interface LayoutFacts {
  directories: { path: string; fileCount: number }[];
  workspaces?: { path: string }[];
  entrypoints: string[];
  platformBoundaries: { kind: string; path: string }[];
  generated: string[];
  ignored: string[];
}

export interface CommandFacts {
  install?: string;
  dev?: string;
  build?: string;
  test?: string;
  testFocused?: string;
  lint?: string;
  typecheck?: string;
  e2e?: string;
}

export interface ContractFacts {
  kind: 'http' | 'rpc' | 'graphql' | 'events' | 'library';
  name: string;
  path: string;
}

export interface SecurityFacts {
  auth: { mechanism: string | null; provider: string | null };
  roles: string[];
  riskyMutations: string[];
  sensitiveEnvKeys: string[];
}

export interface ExistingAgentSetup {
  agentsMd: boolean;
  claudeMd: boolean;
  skills: string[];
  commands: string[];
  agents: string[];
  mcp: string[];
  superpowers: boolean;
}

export interface Risk {
  id: string;
  statement: string;
  evidence: Evidence[];
}

export interface Contradiction {
  id: string;
  statement: string;
  evidence: Evidence[];
  severity: 'warn' | 'error';
}

export interface AnalysisResult {
  root: string;
  target: { name: string; vcs: 'git' | 'none'; commit: string | null };
  stack: StackFacts;
  layout: LayoutFacts;
  commands: CommandFacts;
  contracts: ContractFacts[];
  security: SecurityFacts;
  existing: ExistingAgentSetup;
  contradictions: Contradiction[];
  risks: Risk[];
  facts: Fact[];
  ignored: string[];
  generatedFiles: string[];
  hasWorkspaces: boolean;
  hasMobileNative: boolean;
  hasServer: boolean;
  published: boolean;
  empty: boolean;
}

export interface DetectionRule {
  key: string;
  value: unknown;
  weight?: number;
}

export interface OptionalSkill {
  id: string;
  when: string;
}

export interface ProfileSpec {
  id: ProfileId;
  title: string;
  detection: DetectionRule[];
  requiredSkills: string[];
  optionalSkills: OptionalSkill[];
  mcpCandidates: McpEntry[];
  commands: string[];
  evals: string[];
  risks: string[];
  requiredQuestions: string[];
}

export interface Artifact {
  path: string;
  kind: 'file' | 'managed-block' | 'jsonc-key' | 'symlink';
  content: string;
  blockId?: string;
  source?: string;
  skillId?: string;
}

export type McpEntry = {
  name: string;
  type: 'local' | 'remote';
  url?: string;
  command?: string[];
  reason?: string;
  enabled?: boolean;
  configPath?: string;
};

export type ManifestFileKind = 'file' | 'managed-block' | 'jsonc-key';

export interface ManifestFile {
  path: string;
  kind: ManifestFileKind;
  hash: string;
  template: string;
  blockId?: string;
  adopted?: boolean;
  /** Canonical owned JSONC subtree, so unrelated user keys never conflict or block removal. */
  owned?: string;
}

export interface ManifestSymlink {
  path: string;
  target: string;
  strategy: 'symlink' | 'copy';
}

export interface Manifest {
  schemaVersion: 1;
  setupVersion: string;
  generatedAt: string;
  profile: ProfileId;
  clients: { primary: ClientId; optional: ClientId[] };
  target: { name: string; commit: string | null };
  files: ManifestFile[];
  symlinks: ManifestSymlink[];
  skills: { id: string; path: string; source: string }[];
  mcp: { name: string; type: 'local' | 'remote'; url?: string; configPath: string }[];
  validators: { commands: string[] };
  application: {
    managedRoots: string[];
    boundaryHashes: Record<string, string>;
    outsideTouched: string[];
  };
  analysis: { profile: ProfileId; confidence: number };
}

export interface Diagnostic {
  id: string;
  severity: 'error' | 'warning' | 'info';
  path?: string;
  message: string;
  repair?: string;
  fixable?: boolean;
}

export type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };

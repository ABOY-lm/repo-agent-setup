import type { Artifact } from '../../types.ts';
import { generateCommands } from '../commands.ts';
import { generateReviewer } from '../reviewer.ts';

export interface AdapterContext {
  profile: import('../../types.ts').ProjectProfile;
  skills: string[];
  clients: string[];
  commands?: string[];
}

export function generateOpencodeAdapter(ctx: AdapterContext): Artifact[] {
  const config = [
    '{',
    '  "$schema": "https://opencode.ai/config.json",',
    '  "instructions": ["AGENTS.md"],',
    '}',
  ].join('\n');
  const artifacts: Artifact[] = [
    { path: 'opencode.jsonc', kind: 'jsonc-key', content: config },
    { path: '.opencode/agents/reviewer.md', kind: 'file', content: generateReviewer('opencode', ctx.profile)?.content ?? '' },
    ...generateCommands(ctx.commands ?? ['plan-feature', 'verify-change', 'review-change', 'update-agent-setup'], ctx.profile),
  ];
  return artifacts;
}

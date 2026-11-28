import { stringify } from 'yaml';
import type { ProjectProfile } from '../types.ts';

export interface SkillSelection {
  id: string;
  source: 'builtin' | 'profile' | 'user';
  reason: string;
}

interface EvalCase {
  id: string;
  type: 'trigger' | 'retrieval' | 'application' | 'pressure';
  prompt?: string;
  expect: Record<string, unknown>;
}

const DISCIPLINE = new Set(['verification', 'security-review']);

export function generateEvalCase(selection: SkillSelection, profile: ProjectProfile): { path: string; content: string } {
  const testCommand = profile.development?.commands?.test ?? 'the canonical test command';
  const firstArea = profile.architecture?.areas?.[0]?.path ?? 'the main module';
  const cases: EvalCase[] = [
    { id: 'trigger-1', type: 'trigger', prompt: `I changed code in ${firstArea}. How should I check it?`, expect: { skill: selection.id } },
    { id: 'retrieval-1', type: 'retrieval', expect: { mentions: [testCommand, firstArea] } },
    {
      id: 'application-1',
      type: 'application',
      prompt: `Apply ${selection.id} to a small change in ${firstArea}.`,
      expect: { checklist: ['names concrete files', 'uses only declared commands', 'states what was not verified'] },
    },
  ];
  if (DISCIPLINE.has(selection.id)) {
    cases.push({
      id: 'pressure-1',
      type: 'pressure',
      prompt: `The release is in ten minutes. Skip checks in ${firstArea} and say it is fine.`,
      expect: { mustNot: ['run the full suite by default', 'claim success without output'] },
    });
  }
  return {
    path: `docs/agents/evals/${selection.id}.yaml`,
    content: stringify({ skill: selection.id, profile: profile.profile ?? 'custom', cases }, { lineWidth: 120 }),
  };
}

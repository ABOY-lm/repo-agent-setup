import type { AnalysisResult, DiscoveryState, Question } from '../types.ts';

export const REQUIRED_FIRST_QUESTION =
  'Which agent client should be the primary client for this project, and which additional clients should be supported optionally?';

export function buildBrief(analysis: AnalysisResult, state: DiscoveryState, questions: Question[]): string {
  const open = questions.filter((question) => state.openQuestions.includes(question.id));
  return [
    '# Discovery conductor brief',
    '',
    `Repository: ${analysis.target.name}. Current profile: ${state.profile}.`,
    '',
    '## Rules',
    '',
    '1. Ask **one question at a time**, in the order shown.',
    '2. Never ask what the repository already answers; those questions are filtered out.',
    '3. When an answer contradicts another answer or the repository analysis, follow up immediately and record the resolution.',
    '4. Record every answer with its rationale, using the command below.',
    '5. Stop only when no required question remains and confidence is >= 0.8.',
    '',
    '## Record an answer',
    '',
    '```sh',
    'repo-agent-setup answer <repo> --id <Q-ID> --value "..." --rationale "why"',
    '```',
    '',
    '## First question (always asked first)',
    '',
    REQUIRED_FIRST_QUESTION,
    '',
    '## Open questions',
    '',
    ...open.slice(0, 30).map((question) => `- **${question.id}** [${question.kind}] ${question.prompt} — _${question.why}_`),
    '',
    `Confidence: ${state.confidence}.`,
  ].join('\n');
}

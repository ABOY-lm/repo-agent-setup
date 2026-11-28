import type { Risk, SecurityFacts } from '../types.ts';

export function deriveRisks(security: SecurityFacts, hasMigrations: boolean, hasDatabase: boolean): Risk[] {
  const risks: Risk[] = [];
  if (security.riskyMutations.length > 0) {
    risks.push({
      id: 'destructive-actions',
      statement: `Destructive actions detected: ${security.riskyMutations.join(', ')}`,
      evidence: [{ path: 'source', note: security.riskyMutations.join(', ') }],
    });
  }
  if (hasDatabase && !hasMigrations) {
    risks.push({ id: 'missing-migrations', statement: 'Database used without a migrations directory', evidence: [{ path: 'package.json' }] });
  }
  if (security.sensitiveEnvKeys.length > 0) {
    risks.push({
      id: 'sensitive-env-names',
      statement: `Sensitive environment keys (names only): ${security.sensitiveEnvKeys.join(', ')}`,
      evidence: [{ path: '.env.example' }],
    });
  }
  return risks;
}

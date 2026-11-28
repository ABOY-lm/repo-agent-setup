export interface SecretFinding {
  rule: string;
  line: number;
}

interface Rule {
  name: string;
  pattern: RegExp;
}

export const SECRET_RULES: readonly Rule[] = [
  { name: 'github-token', pattern: /ghp_[A-Za-z0-9]{30,}/g },
  { name: 'github-token', pattern: /github_pat_[A-Za-z0-9_]{40,}/g },
  { name: 'anthropic-token', pattern: /sk-ant-[A-Za-z0-9_-]{20,}/g },
  { name: 'openai-token', pattern: /\bsk-[A-Za-z0-9]{32,}/g },
  { name: 'aws-access-key', pattern: /AKIA[0-9A-Z]{16}/g },
  { name: 'private-key', pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'slack-token', pattern: /xox[baprs]-[A-Za-z0-9-]{10,}/g },
  { name: 'secret-assignment', pattern: /(?:api[_-]?key|token|secret|password)\s*[:=]\s*['"][^'"\s]{16,}['"]/gi },
];

export function scanSecrets(text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const rule of SECRET_RULES) {
    for (const match of text.matchAll(rule.pattern)) {
      const index = match.index ?? 0;
      findings.push({ rule: rule.name, line: text.slice(0, index).split('\n').length });
    }
  }
  return findings;
}

export function redact(text: string): string {
  let out = text;
  for (const rule of SECRET_RULES) out = out.replace(rule.pattern, '[redacted]');
  return out;
}

import { parse } from 'yaml';

export function parseFrontmatter(content: string): Record<string, unknown> {
  const match = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return {};
  return parse(match[1] as string) as Record<string, unknown>;
}

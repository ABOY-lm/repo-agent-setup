import { parse as parseJsonc } from 'jsonc-parser';
import { parse as parseYaml } from 'yaml';

export function parseFrontmatter(content: string): Record<string, unknown> {
  const match = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) throw new Error('missing frontmatter');
  return parseYaml(match[1] as string) as Record<string, unknown>;
}

export { parseJsonc };

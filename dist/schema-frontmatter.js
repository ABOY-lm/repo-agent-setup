import { parse } from 'yaml';
export function parseFrontmatter(content) {
    const match = content.match(/^---\n([\s\S]*?)\n---\n/);
    if (!match)
        return {};
    return parse(match[1]);
}

import type { Artifact, McpEntry, ProjectProfile } from '../types.ts';

export function generateMcp(_profile: ProjectProfile, enabled: McpEntry[]): Artifact {
  const servers: Record<string, unknown> = {};
  for (const entry of enabled) {
    if (entry.type === 'local' && entry.command) servers[entry.name] = { type: 'local', command: entry.command };
    else if (entry.url) servers[entry.name] = { type: 'remote', url: entry.url };
  }
  // `mcp.servers` is the shape opencode's config schema expects; emitting it with
  // JSON.stringify keeps the file valid JSONC (no trailing comma).
  const config = { $schema: 'https://opencode.ai/config.json', mcp: { servers } };
  return { path: 'opencode.jsonc', kind: 'jsonc-key', content: `${JSON.stringify(config, null, 2)}\n` };
}

export function generateMcpFallback(entries: McpEntry[]): string {
  if (entries.length === 0) return 'No MCP servers are configured. Use the Markdown docs in this repository.';
  return entries
    .map((entry) => `- ${entry.name}: sign in through your client (\`/mcps\`). If unavailable, use the project Markdown docs and skill references instead.`)
    .join('\n');
}

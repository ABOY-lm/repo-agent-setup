import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { writeAtomic } from "../core/fs-ops.js";
export async function writeAnalysisReport(root, result) {
    const rel = '.agent-setup/repository-analysis.md';
    const lines = [
        `# Repository Analysis — ${result.target.name}`,
        '',
        '## Stack',
        '',
        ...result.stack.languages.map((l) => `- language: ${l.name}${l.version ? ` ${l.version}` : ''}`),
        ...result.stack.frameworks.map((f) => `- framework: ${f.name} (${f.evidence.map((e) => e.path).join(', ')})`),
        `- package managers: ${result.stack.packageManagers.join(', ') || 'none'}`,
        `- lockfiles: ${result.stack.lockfiles.join(', ') || 'none'}`,
        '',
        '## Layout',
        '',
        ...result.layout.directories.map((d) => `- ${d.path}/ (${d.fileCount} entries)`),
        `workspaces: ${result.layout.workspaces?.map((w) => w.path).join(', ') || 'none'}`,
        `generated: ${result.layout.generated.join(', ') || 'none'}`,
        '',
        '## Commands',
        '',
        ...Object.entries(result.commands).map(([name, command]) => `- ${name}: \`${command}\``),
        '',
        '## Facts',
        '',
        '| id | key | statement | evidence |',
        '|---|---|---|---|',
        ...result.facts.map((f) => `| ${f.id} | ${f.key} | ${f.statement} | ${f.evidence.map((e) => e.line ? `${e.path}:${e.line}` : e.path).join(', ')} |`),
        '',
        '## Risks and contradictions',
        '',
        ...result.risks.map((r) => `- risk ${r.id}: ${r.statement}`),
        ...result.contradictions.map((c) => `- contradiction ${c.id}: ${c.statement}`),
    ];
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    await writeAtomic(abs, `${lines.join('\n')}\n`);
    return rel;
}

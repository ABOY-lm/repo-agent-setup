import { DuplicateBlockError } from './errors.ts';

export const BLOCK_BEGIN = '<!-- BEGIN:repo-agent-setup -->';
export const BLOCK_END = '<!-- END:repo-agent-setup -->';

interface BlockRange {
  start: number;
  end: number;
}

function rawLine(line: string): string {
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function blockRange(text: string): BlockRange | null {
  const lines = text.split('\n');
  let fence: string | null = null;
  const begins: number[] = [];
  const ends: number[] = [];

  lines.forEach((line, index) => {
    const clean = rawLine(line).trim();
    if (fence) {
      if (clean.startsWith(fence)) fence = null;
      return;
    }
    if (clean.startsWith('```') || clean.startsWith('~~~')) {
      fence = clean.startsWith('```') ? '```' : '~~~';
      return;
    }
    const value = rawLine(line);
    if (value === BLOCK_BEGIN) begins.push(index);
    if (value === BLOCK_END) ends.push(index);
  });

  if (begins.length > 1 || ends.length > 1) throw new DuplicateBlockError('markdown document');
  if (begins.length === 0 || ends.length === 0) return null;
  if ((begins[0] as number) > (ends[0] as number)) return null;
  return { start: begins[0] as number, end: ends[0] as number };
}

export function hasBlock(text: string): boolean {
  return blockRange(text) !== null;
}

export function readBlock(text: string): string | null {
  const range = blockRange(text);
  if (!range) return null;
  return text.split('\n').slice(range.start + 1, range.end).map(rawLine).join('\n');
}

function buildLines(body: string, eol: string): string[] {
  const block = [BLOCK_BEGIN, ...body.split(/\r?\n/), BLOCK_END];
  return block.map((line) => `${line}${eol}`);
}

export function upsertBlock(text: string, body: string): { content: string; changed: boolean } {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split('\n');
  const blockLines = buildLines(body, eol);

  const range = blockRange(text);
  if (range) {
    const before = lines.slice(0, range.start);
    const after = lines.slice(range.end + 1);
    const rebuilt = [...before, ...blockLines.map((line) => line.replace(/\n$/, '')), ...after].join('\n');
    return { content: rebuilt, changed: rebuilt !== text };
  }

  const needsNewline = text.length > 0 && !text.endsWith('\n');
  const separator = needsNewline ? eol : '';
  const rebuilt = `${text}${separator}${eol}${blockLines.join('')}`;
  return { content: rebuilt, changed: rebuilt !== text };
}

export function removeBlock(text: string): string {
  const range = blockRange(text);
  if (!range) return text;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split('\n').map(rawLine);
  const rebuilt = [...lines.slice(0, range.start), ...lines.slice(range.end + 1)].join(eol);
  return rebuilt.replace(/\n{3,}$/, '\n\n');
}

import { DuplicateBlockError } from './errors.ts';

export const BLOCK_BEGIN = '<!-- BEGIN:repo-agent-setup -->';
export const BLOCK_END = '<!-- END:repo-agent-setup -->';
export const HASH_BLOCK_BEGIN = '# BEGIN:repo-agent-setup';
export const HASH_BLOCK_END = '# END:repo-agent-setup';

export interface BlockMarkers {
  begin: string;
  end: string;
}

interface BlockRange {
  start: number;
  end: number;
}

// `.gitignore` uses `#` for comments, so HTML comment markers would be invalid there.
export function blockMarkers(path?: string): BlockMarkers {
  if (path && /(^|\/)\.gitignore$/.test(path)) return { begin: HASH_BLOCK_BEGIN, end: HASH_BLOCK_END };
  return { begin: BLOCK_BEGIN, end: BLOCK_END };
}

function rawLine(line: string): string {
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function rangeFor(text: string, markers: BlockMarkers): BlockRange | null {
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
    if (clean === markers.begin) begins.push(index);
    if (clean === markers.end) ends.push(index);
  });

  if (begins.length > 1 || ends.length > 1) throw new DuplicateBlockError('markdown document');
  if (begins.length === 0 || ends.length === 0) return null;
  if ((begins[0] as number) > (ends[0] as number)) return null;
  return { start: begins[0] as number, end: ends[0] as number };
}

// Reads either the marker style for the path or the legacy HTML markers, so an
// existing setup migrates to the right marker style on its next write.
function blockRange(text: string, path?: string): BlockRange | null {
  const preferred = blockMarkers(path);
  const candidates = [preferred];
  if (preferred.begin !== BLOCK_BEGIN) candidates.push({ begin: BLOCK_BEGIN, end: BLOCK_END });
  const found: BlockRange[] = [];
  for (const markers of candidates) {
    const range = rangeFor(text, markers);
    if (range) found.push(range);
  }
  if (found.length > 1) throw new DuplicateBlockError('markdown document');
  return found[0] ?? null;
}

export function hasBlock(text: string, path?: string): boolean {
  return blockRange(text, path) !== null;
}

export function readBlock(text: string, path?: string): string | null {
  const range = blockRange(text, path);
  if (!range) return null;
  return text.split('\n').slice(range.start + 1, range.end).map(rawLine).join('\n');
}

function buildLines(body: string, eol: string, path?: string): string[] {
  const markers = blockMarkers(path);
  const block = [markers.begin, ...body.split(/\r?\n/), markers.end];
  return block.map((line) => `${line}${eol}`);
}

export function upsertBlock(text: string, body: string, path?: string): { content: string; changed: boolean } {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split('\n');
  const blockLines = buildLines(body, eol, path);

  const range = blockRange(text, path);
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

export function removeBlock(text: string, path?: string): string {
  const range = blockRange(text, path);
  if (!range) return text;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split('\n').map(rawLine);
  const rebuilt = [...lines.slice(0, range.start), ...lines.slice(range.end + 1)].join(eol);
  return rebuilt.replace(/\n+$/, eol);
}

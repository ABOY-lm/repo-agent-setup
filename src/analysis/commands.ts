import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { CommandFacts, Evidence, StackFacts } from '../types.ts';

export interface CommandAnalysis {
  commands: CommandFacts;
  evidence: Record<string, Evidence[]>;
}

function findScriptLine(text: string, script: string): number | undefined {
  const lines = text.split('\n');
  const index = lines.findIndex((line) => new RegExp(`"${script}"\\s*:`).test(line));
  return index === -1 ? undefined : index + 1;
}

export async function analyzeCommands(root: string, stack: StackFacts): Promise<CommandAnalysis> {
  const commands: CommandFacts = {};
  const evidence: Record<string, Evidence[]> = {};
  const packageText = existsSync(join(root, 'package.json')) ? readFileSync(join(root, 'package.json'), 'utf8') : null;
  const scripts: Record<string, string> = packageText ? (JSON.parse(packageText).scripts ?? {}) : {};
  const pm = stack.packageManagers[0] ?? 'npm';

  if (packageText) {
    commands.install ??= `${pm} install`;
    evidence.install ??= [{ path: 'package.json', note: 'package manifest' }];
  }

  const scriptMap: Record<string, keyof CommandFacts> = {
    dev: 'dev', start: 'dev', build: 'build', test: 'test', lint: 'lint', check: 'typecheck', typecheck: 'typecheck', e2e: 'e2e',
  };
  for (const [script, key] of Object.entries(scriptMap)) {
    if (!scripts[script] || commands[key]) continue;
    (commands as Record<string, string>)[key] = `${pm} ${script}`;
    evidence[key] = [{ path: 'package.json', line: findScriptLine(packageText ?? '', script) }];
  }

  const testScripts = Object.entries(scripts).filter(([name]) => /test|spec/.test(name)).map(([, value]) => value).join(' ');
  let focused: string | null = null;
  if (/vitest/.test(testScripts)) focused = `${pm} exec vitest run <file>`;
  else if (/jest/.test(testScripts)) focused = `${pm} exec jest <file>`;
  else if (/playwright/.test(testScripts)) focused = `${pm} exec playwright test <file>`;
  else if (existsSync(join(root, 'pyproject.toml'))) focused = 'python -m pytest <file>';
  else if (packageText) focused = `${pm} test -- <file>`;
  if (focused) {
    commands.testFocused = focused;
    evidence.testFocused = [{ path: 'package.json', note: 'test runner' }];
  }

  const workflows = join(root, '.github', 'workflows');
  if (existsSync(workflows)) {
    for (const file of readdirSync(workflows).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))) {
      const rel = `.github/workflows/${file}`;
      const text = readFileSync(join(root, rel), 'utf8');
      for (const match of text.matchAll(/^\s*-?\s*run:\s*(.+)$/gm)) {
        const run = (match[1] ?? '').trim();
        const scriptName = Object.keys(scripts).find((name) => run === `${pm} ${name}`);
        if (scriptName) evidence[scriptMap[scriptName] ?? scriptName] = [...(evidence[scriptMap[scriptName] ?? scriptName] ?? []), { path: rel, note: run }];
      }
    }
  }

  return { commands, evidence };
}

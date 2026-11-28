import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

export function runValidator(root: string, script = 'scripts/validate-agent-setup.mjs'): number {
  const result = spawnSync(process.execPath, [join(root, script)], { cwd: root, encoding: 'utf8' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

export function runCli(root: string, args: string[], cliPath: string): { status: number; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [cliPath, ...args], { cwd: root, encoding: 'utf8' });
  if (result.error) throw result.error;
  return { status: result.status ?? 1, stdout: result.stdout, stderr: result.stderr };
}

#!/usr/bin/env node
// Deterministic example generator: writes or checks transcripts for three projects.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(root, 'src/bin.ts');
const check = process.argv.includes('--check');
const configs = [
  { name: 'nextjs-web', profile: 'web', files: {
    'package.json': '{"name":"acme-web","scripts":{"dev":"next dev","build":"next build","test":"vitest run"},"devDependencies":{"next":"15.0.0","react":"19.0.0","vitest":"3.0.0","@playwright/test":"1.50.0"},"packageManager":"pnpm@10.0.0"}\n',
    'pnpm-lock.yaml': 'lockfileVersion: 9.0\n',
    'tsconfig.json': '{}\n',
    'app/page.tsx': 'export default function Page() { return null; }\n',
    'app/api/route.ts': 'export async function GET() { return new Response("ok"); }\n',
  } },
  { name: 'expo-mobile', profile: 'mobile', files: {
    'package.json': '{"name":"acme-mobile","scripts":{"start":"expo start","test":"jest"},"dependencies":{"expo":"53.0.0","react-native":"0.79.0","@react-navigation/native":"7.0.0"}}\n',
    'app.json': '{"expo":{"name":"acme"}}\n',
    'app/_layout.tsx': 'export default function Layout() { return null; }\n',
    'ios/Podfile': 'platform :ios\n',
    'android/build.gradle': 'android {}\n',
  } },
  { name: 'fastapi-backend', profile: 'backend', files: {
    'pyproject.toml': '[project]\nname = "acme-api"\ndependencies = ["fastapi", "sqlalchemy", "alembic"]\n[tool.pytest.ini_options]\n',
    'app/main.py': 'from fastapi import FastAPI\napp = FastAPI()\n',
    'app/auth.py': 'import jwt\nfrom fastapi.security import OAuth2PasswordBearer\noauth2 = OAuth2PasswordBearer(tokenUrl="token")\n',
    'migrations/versions/0001_init.py': 'def upgrade(): pass\n',
    'tests/test_main.py': 'def test_root(): pass\n',
  } },
];

function run(args, cwd = root) {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
  if (result.error) throw result.error;
  return `${result.stdout}${result.stderr}`
    .split(cwd.split('/').at(-1) ?? '').join('<repo-name>')
    .split(root).join('<project>')
    .split(cwd).join('<repo>');
}

function makeRepo(config, dir) {
  for (const [path, content] of Object.entries(config.files)) {
    const abs = join(dir, path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
}

let failed = false;
for (const config of configs) {
  const exampleDir = join(root, 'examples', config.name);
  const tmp = mkdtempSync(join(tmpdir(), `example-${config.name}-`));
  makeRepo(config, tmp);
  mkdirSync(join(tmp, '.agent-setup'), { recursive: true });
  writeFileSync(join(tmp, '.agent-setup/discovery-state.json'), JSON.stringify({ profile: config.profile, clients: { primary: 'opencode', optional: [] }, answers: {}, openQuestions: [], confidence: 0.95, contradictions: [] }, null, 2));

  const outputs = {
    'discovery/answers.txt': `profile=${config.profile}\nclient=opencode\n`,
    'analysis/analysis.txt': run(['analyze', tmp, '--json'], tmp),
    'design/design.txt': `profile=${config.profile}\n`,
    'plan/plan.txt': run(['plan', tmp]),
    'install.txt': run(['install', tmp, '--profile', config.profile, '--client', 'opencode', '--yes']),
    'doctor.txt': run(['doctor', tmp]),
    'update-test/second-install.txt': run(['install', tmp, '--profile', config.profile, '--client', 'opencode', '--yes']),
    'update-test/update-dry-run.txt': run(['update', tmp, '--dry-run']),
    'remove-test/remove.txt': run(['remove', tmp, '--yes']),
  };

  const generated = { 'AGENTS.md': readIf(join(tmp, 'AGENTS.md')), 'opencode.jsonc': readIf(join(tmp, 'opencode.jsonc')) };
  for (const [file, content] of Object.entries(outputs)) {
    const abs = join(exampleDir, file);
    if (check) {
      if (!existsRead(abs) || readFileSync(abs, 'utf8') !== content) { console.error(`${config.name}: drift in ${file}`); failed = true; }
    } else {
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, content);
    }
  }
  const treePath = join(exampleDir, 'generated/tree.json');
  const treeText = `${JSON.stringify(generated, null, 2)}\n`;
  if (check) {
    if (!existsRead(treePath) || readFileSync(treePath, 'utf8') !== treeText) { console.error(`${config.name}: drift in generated tree`); failed = true; }
  } else {
    mkdirSync(dirname(treePath), { recursive: true });
    writeFileSync(treePath, treeText);
  }
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`examples: ${check ? 'verified' : 'written'}`);
if (failed) process.exitCode = 1;

function readIf(path) { return existsRead(path) ? readFileSync(path, 'utf8') : ''; }
function existsRead(path) { try { return readFileSync(path).length >= 0; } catch { return false; } }

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AnalysisResult } from '../../src/types.ts';

export function makeAnalysis(partial: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    root: '',
    target: { name: 'fixture', vcs: 'none', commit: null },
    stack: { languages: [], frameworks: [], packageManagers: [], runtimes: {}, lockfiles: [] },
    layout: { directories: [], entrypoints: [], platformBoundaries: [], generated: [], ignored: [] },
    commands: {},
    contracts: [],
    security: { auth: { mechanism: null, provider: null }, roles: [], riskyMutations: [], sensitiveEnvKeys: [] },
    existing: { agentsMd: false, claudeMd: false, skills: [], commands: [], agents: [], mcp: [], superpowers: false },
    contradictions: [],
    risks: [],
    facts: [],
    ignored: [],
    generatedFiles: [],
    hasWorkspaces: false,
    hasMobileNative: false,
    hasServer: false,
    published: false,
    empty: false,
    ...partial,
  };
}

function put(root: string, rel: string, content = ''): void {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

export type FixtureName = 'next' | 'expo' | 'fastapi' | 'monorepo' | 'empty' | 'contradictory' | 'sensitive' | 'existing' | 'partial-setup';

export function createFixture(name: FixtureName, root: string): void {
  if (name !== 'empty') put(root, '.gitignore', 'node_modules/\ndist/\ncoverage/\n');

  if (name === 'next' || name === 'contradictory') {
    put(root, 'package.json', JSON.stringify({
      name: name === 'next' ? 'acme-web' : 'docs-web',
      scripts: { dev: 'next dev', build: 'next build', test: 'vitest run', lint: 'oxlint' },
      devDependencies: { next: '15.0.0', react: '19.0.0', typescript: '5.9.0', vitest: '3.0.0', '@playwright/test': '1.50.0' },
      engines: { node: '>=22' },
      packageManager: 'pnpm@10.0.0',
    }, null, 2));
    put(root, 'pnpm-lock.yaml', 'lockfileVersion: 9.0\n');
    put(root, 'tsconfig.json', '{}');
    put(root, 'next.config.mjs', 'export default {};\n');
    put(root, 'tailwind.config.ts', 'export default {};\n');
    put(root, 'app/page.tsx', 'export default function Page() { return null; }\n');
    put(root, 'app/api/route.ts', 'export async function GET() { return new Response("ok"); }\n');
    put(root, 'apps/web/src/page.tsx', 'export default function Page() { return null; }\n');
    put(root, '.github/workflows/ci.yml', 'jobs:\n  test:\n    steps:\n      - run: pnpm test\n');
  }

  if (name === 'contradictory') {
    put(root, 'README.md', 'Use npm for all commands. Node 18 is supported. We do not use Tailwind.\n');
    put(root, '.nvmrc', '18\n');
    put(root, 'yarn.lock', '# yarn lockfile\n');
    put(root, '.github/workflows/ci.yml', 'jobs:\n  test:\n    steps:\n      - run: npm run check\n');
  }

  if (name === 'expo') {
    put(root, 'package.json', JSON.stringify({
      name: 'acme-mobile',
      scripts: { start: 'expo start', test: 'jest' },
      dependencies: { expo: '53.0.0', 'react-native': '0.79.0', '@react-navigation/native': '7.0.0' },
      engines: { node: '>=22' },
    }, null, 2));
    put(root, 'app.json', '{"expo":{"name":"acme"}}\n');
    put(root, 'app/_layout.tsx', 'export default function Layout() { return null; }\n');
    put(root, 'app/login.web.tsx', 'export default function LoginWeb() { return null; }\n');
    put(root, 'ios/Podfile', 'platform :ios\n');
    put(root, 'android/build.gradle', 'android {}\n');
  }

  if (name === 'fastapi') {
    put(root, 'pyproject.toml', '[project]\nname = "acme-api"\ndependencies = ["fastapi", "sqlalchemy", "alembic"]\n[tool.pytest.ini_options]\n');
    put(root, 'app/main.py', 'from fastapi import FastAPI\napp = FastAPI()\n');
    put(root, 'app/auth.py', 'import jwt\nfrom fastapi.security import OAuth2PasswordBearer\n\noauth2 = OAuth2PasswordBearer(tokenUrl="token")\n\ndef current_user(token: str): return jwt.decode(token, "key")\n');
    put(root, 'migrations/versions/0001_init.py', 'def upgrade(): pass\n');
    put(root, 'tests/test_main.py', 'def test_root(): pass\n');
    put(root, 'Dockerfile', 'FROM python:3.13\n');
  }

  if (name === 'monorepo') {
    put(root, 'pnpm-workspace.yaml', 'packages:\n  - apps/web\n  - packages/core\n');
    put(root, 'package.json', JSON.stringify({ name: 'acme-monorepo', scripts: { test: 'turbo test' }, packageManager: 'pnpm@10.0.0' }, null, 2));
    put(root, 'pnpm-lock.yaml', 'lockfileVersion: 9.0\n');
    put(root, 'apps/web/package.json', '{"name":"@acme/web","scripts":{"test":"vitest run"}}\n');
    put(root, 'packages/core/package.json', '{"name":"@acme/core","scripts":{"test":"vitest run"}}\n');
    put(root, 'apps/web/src/page.tsx', 'export default function Page() { return null; }\n');
    put(root, 'packages/core/src/index.ts', 'export const x = 1;\n');
  }

  if (name === 'sensitive') {
    put(root, '.env.example', 'STRIPE_SECRET_KEY=\nDATABASE_URL=\n');
    put(root, '.env', 'STRIPE_SECRET_KEY=sk-ant-REALVALUE-abcdefghijklmnopqrstuvwxyz\n');
    put(root, 'package.json', '{"name":"sensitive","scripts":{"test":"node --test"}}\n');
  }

  if (name === 'existing' || name === 'partial-setup') {
    put(root, 'package.json', '{"name":"existing","scripts":{"test":"node --test"}}\n');
    put(root, 'AGENTS.md', '# House rules\n\nBe kind.\n');
    if (name === 'existing') {
      put(root, '.agents/skills/foo/SKILL.md', '---\nname: foo\ndescription: Use when foo\n---\nfoo\n');
      put(root, '.opencode/agents/reviewer.md', '---\ndescription: Reviews\n---\n');
      put(root, '.claude/skills/bar/SKILL.md', '---\nname: bar\ndescription: Use when bar\n---\nbar\n');
      put(root, '.cursor/rules/rules.mdc', '---\nalwaysApply: false\n---\n');
      put(root, 'opencode.jsonc', '{\n  // keep\n  "mcp": { "servers": { "docs": { "type": "remote", "url": "https://e.x/mcp" } } },\n}\n');
    }
  }
}

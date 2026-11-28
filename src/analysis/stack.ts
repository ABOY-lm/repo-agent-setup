import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Evidence, StackFacts } from '../types.ts';

const FRAMEWORK_DEPS: Record<string, string> = {
  next: 'next',
  nuxt: 'nuxt',
  sveltekit: 'svelte',
  '@sveltejs/kit': 'svelte',
  remix: 'remix',
  '@remix-run/react': 'remix',
  react: 'react',
  expo: 'expo',
  'react-native': 'react-native',
  fastapi: 'fastapi',
  django: 'django',
  express: 'express',
  '@nestjs/core': 'nest',
  vite: 'vite',
  mantine: 'mantine',
};

function readText(root: string, rel: string): string | null {
  const abs = join(root, rel);
  return existsSync(abs) ? readFileSync(abs, 'utf8') : null;
}

export async function analyzeStack(root: string): Promise<StackFacts> {
  const facts: StackFacts = {
    languages: [],
    frameworks: [],
    packageManagers: [],
    runtimes: {},
    lockfiles: [],
  };

  const pkgText = readText(root, 'package.json');
  let deps: Record<string, string> = {};
  let devDeps: Record<string, string> = {};
  if (pkgText) {
    const pkg = JSON.parse(pkgText) as Record<string, unknown>;
    deps = (pkg.dependencies ?? {}) as Record<string, string>;
    devDeps = (pkg.devDependencies ?? {}) as Record<string, string>;
    const manager = typeof pkg.packageManager === 'string' ? pkg.packageManager.split('@')[0] : 'npm';
    facts.packageManagers.push(manager ?? 'npm');
    const engines = (pkg.engines ?? {}) as Record<string, string>;
    if (engines.node) facts.runtimes.node = engines.node;
  }

  for (const file of ['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock', 'bun.lockb', 'poetry.lock', 'uv.lock', 'Cargo.lock', 'go.sum']) {
    if (existsSync(join(root, file))) facts.lockfiles.push(file);
  }

  if (existsSync(join(root, 'tsconfig.json')) || devDeps.typescript || deps.typescript) facts.languages.push({ name: 'typescript' });
  if (pkgText) facts.languages.push({ name: 'javascript' });
  const pyproject = readText(root, 'pyproject.toml') ?? readText(root, 'requirements.txt');
  if (pyproject) facts.languages.push({ name: 'python' });
  if (existsSync(join(root, 'go.mod'))) facts.languages.push({ name: 'go' });
  if (existsSync(join(root, 'Cargo.toml'))) facts.languages.push({ name: 'rust' });

  const allDeps = { ...deps, ...devDeps };
  const seen = new Set<string>();
  for (const [dep] of Object.entries(allDeps)) {
    const framework = FRAMEWORK_DEPS[dep];
    if (framework && !seen.has(framework)) {
      seen.add(framework);
      const evidence: Evidence = { path: 'package.json', note: `dependency ${dep}` };
      facts.frameworks.push({ name: framework, evidence: [evidence] });
    }
  }

  for (const file of ['app.json', 'app.config.js', 'app.config.ts']) {
    if (existsSync(join(root, file))) {
      if (!seen.has('expo')) facts.frameworks.push({ name: 'expo', evidence: [{ path: file }] });
      seen.add('expo');
    }
  }
  for (const [file, name] of [['next.config.mjs', 'next'], ['nuxt.config.ts', 'nuxt'], ['vite.config.ts', 'vite']] as const) {
    if (existsSync(join(root, file)) && !seen.has(name)) facts.frameworks.push({ name, evidence: [{ path: file }] });
  }
  if (pyproject?.includes('fastapi') && !seen.has('fastapi')) facts.frameworks.push({ name: 'fastapi', evidence: [{ path: 'pyproject.toml' }] });
  if (pyproject?.includes('django') && !seen.has('django')) facts.frameworks.push({ name: 'django', evidence: [{ path: 'pyproject.toml' }] });

  for (const file of ['.nvmrc', '.node-version', '.tool-versions']) {
    const text = readText(root, file)?.trim();
    if (text) facts.runtimes.node ??= text;
  }

  // Directories are inspected in layout.ts; here we only need names for generated detection.
  if (!facts.languages.some((l) => l.name === 'typescript') && readdirSync(root).includes('src')) {
    facts.languages.push({ name: 'javascript' });
  }

  return facts;
}

export function isPublished(stack: StackFacts, root: string): boolean {
  const pkgText = readText(root, 'package.json');
  if (!pkgText) return false;
  const pkg = JSON.parse(pkgText) as Record<string, unknown>;
  if (pkg.private === true) return false;
  return Boolean(pkg.bin || pkg.exports || pkg.main || pkg.files);
}

# repo-agent-setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship `repo-agent-setup`, a deterministic installer that gives an arbitrary repository a project-specific, Homarr-style agent setup, with discovery, generation, validation, update, and removal.

**Architecture:** A single Node 22 ESM CLI. Analysis produces evidence-backed facts, the hybrid discovery flow turns them plus confirmed answers into a committed `project-profile.yaml`, generators turn that profile into artifacts, and a manifest + three-way reconciler make install/update/remove idempotent and edit-safe. Only allowlisted paths are ever written; no network, no subprocess except `git rev-parse HEAD`.

**Tech Stack:** TypeScript (erasable syntax), Node >= 22.18, `node:test`, `yaml`, `jsonc-parser`, `tsc` for the published build.

**Spec:** `docs/superpowers/specs/2026-11-28-repo-agent-setup-design.md`

## Global Constraints

- Runtime dependencies: `yaml` and `jsonc-parser` only. No other package may be added without changing the spec.
- `engines.node`: `>=22.18` (native TypeScript type stripping). `npm test` runs `node --test 'test/**/*.test.ts'`.
- Source imports use explicit `.ts` extensions; `tsconfig` sets `allowImportingTsExtensions`, `rewriteRelativeImportExtensions`, `verbatimModuleSyntax`, `erasableSyntaxOnly` (no enums, namespaces, parameter properties).
- No network, no telemetry, no update checks. The only subprocess is `git rev-parse HEAD` (argument array, no shell, 2s timeout, failure ignored).
- Writes only through `src/core/plan.ts` + `src/core/paths.ts`; the allowlist is exactly: `AGENTS.md`, `opencode.jsonc`, `CLAUDE.md`, `.cursor/rules/repo-agent-setup.mdc`, `.agents/**`, `.opencode/**`, `.claude/**`, `.codex/**` (adapter only), `docs/agents/**`, `scripts/validate-agent-setup.mjs`, `.agent-setup-manifest.json`, `.agent-setup/project-profile.yaml`, `.gitignore` (managed block only).
- Never read `.env` values or credential files; scan generated content for secret patterns and abort the write naming only the rule.
- Exit codes: `0` ok, `1` error, `2` usage, `3` needs attention, `4` not found/not a repository.
- Setup version is `0.1.0`; every generated file carries no timestamps except the manifest.
- `AGENTS.md` managed block hard cap: 120 lines. Skill `description` starts `Use when`, max 500 chars.
- Conventional commits; one commit per task; tests and code in the same commit.

## Review Focus

- A path escaping the project root via `..` or a symlinked directory: the write must fail with `OutsideManagedRootsError`, never follow the link.
- `opencode.jsonc` containing comments, trailing commas, and unrelated keys: edits keep all of them byte-for-byte outside the owned subtree.
- An existing `AGENTS.md` that mentions our marker inside a fenced code block: block detection must ignore fenced occurrences and append a real block instead of rewriting the user's text.
- A binary or non-UTF-8 file sitting at a generated path: refuse and report, never decode and rewrite it.
- A repository without symlink support (or a real `.claude/skills` directory with user skills): fall back to copying per-skill and let `doctor` report staleness instead of clobbering.

---

### Task 1: CLI skeleton, toolchain, repository bootstrap

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `LICENSE`, `README.md`, `src/bin.ts`, `src/cli.ts`, `src/version.ts`, `test/cli.test.ts`

**Interfaces:**
- Produces: `main(argv: string[]): Promise<number>` from `src/cli.ts`; `VERSION` from `src/version.ts`; `COMMANDS` (the nine command names) exported for help/tests.

- [ ] **Step 1: Write the failing test** `test/cli.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main, COMMANDS } from '../src/cli.ts';
import { VERSION } from '../src/version.ts';

test('--version prints the version', async () => {
  let out = '';
  const code = await main(['--version'], { out: (s) => (out += s), err: () => {} });
  assert.equal(code, 0);
  assert.equal(out.trim(), VERSION);
});

test('--help lists every command', async () => {
  let out = '';
  await main(['--help'], { out: (s) => (out += s), err: () => {} });
  for (const c of COMMANDS) assert.match(out, new RegExp(`\\b${c}\\b`));
});

test('unknown command is a usage error', async () => {
  let err = '';
  const code = await main(['nope'], { out: () => {}, err: (s) => (err += s) });
  assert.equal(code, 2);
  assert.match(err, /unknown command/i);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test test/cli.test.ts`
Expected: FAIL, `Cannot find module '../src/cli.ts'`.

- [ ] **Step 3: Implement the skeleton**

`package.json`: `"type": "module"`, `"bin": {"repo-agent-setup": "dist/bin.js"}`, scripts `test`, `build` (`tsc -p tsconfig.build.json`), `typecheck` (`tsc --noEmit`), `files` = `dist`, `profiles`, `templates`, `README.md`, `LICENSE`; deps `yaml`, `jsonc-parser`; MIT; no postinstall. `tsconfig.json` with the flags from Global Constraints and `noUncheckedIndexedAccess`. `src/bin.ts` is `#!/usr/bin/env node` + `process.exitCode = await main(process.argv.slice(2))` with a real stdio `IO`. `src/cli.ts` exports `COMMANDS = ['discover','answer','analyze','plan','install','doctor','update','remove','eval']`, handles `--version`/`--help`/unknown, and dispatches via a `switch` whose unimplemented branches return `1` with "not implemented yet" on stderr.

- [ ] **Step 4: Run the test and typecheck**

Run: `node --test test/cli.test.ts && npx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 5: Initialize git and commit**

```bash
git init && git add -A && git commit -m "chore: scaffold repo-agent-setup CLI"
```

### Task 2: Shared types and runtime schemas

**Files:**
- Create: `src/types.ts`, `src/schema.ts`, `src/manifest/schema.ts`, `test/schema.test.ts`

**Interfaces:**
- Produces: `ProfileId`, `ClientId`, `ProvenanceKind`, `Question`, `ValueSpec`, `AnswerRecord`, `DiscoveryState`, `ProjectProfile`, `Fact`, `Evidence`, `AnalysisResult`, `ProfileSpec`, `Artifact`, `Manifest`, `ManifestFile`, `ManifestSymlink`, `McpEntry`, `Diagnostic`.
- Produces: `validateProfile(value: unknown): Result<ProjectProfile>`, `validateManifest(value: unknown): Result<Manifest>`, `Result<T> = {ok: true; value: T} | {ok: false; errors: string[]}` from `src/schema.ts`.
- Consumes: nothing.

- [ ] **Step 1: Write the failing test** `test/schema.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest, validateProfile } from '../src/schema.ts';

const manifest = {
  schemaVersion: 1, setupVersion: '0.1.0', generatedAt: '2026-01-01T00:00:00.000Z',
  profile: 'web', clients: { primary: 'opencode', optional: ['claude'] },
  target: { name: 'demo', commit: null },
  files: [{ path: 'AGENTS.md', kind: 'managed-block', blockId: 'repo-agent-setup', hash: 'sha256:00', template: 'agents-md' }],
  symlinks: [], skills: [], mcp: [],
  validators: { commands: ['node scripts/validate-agent-setup.mjs'] },
  application: { managedRoots: ['AGENTS.md'], boundaryHashes: {}, outsideTouched: [] },
  analysis: { profile: 'web', confidence: 0.9 },
};

test('accepts a minimal manifest', () => assert.equal(validateManifest(manifest).ok, true));
test('rejects a missing schemaVersion', () => {
  const r = validateManifest({ ...manifest, schemaVersion: undefined });
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.errors.join(), /schemaVersion/);
});
test('rejects an unknown profile', () => {
  const r = validateProfile({ profile: 'desktop' });
  assert.equal(r.ok, false);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test test/schema.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement types and validators**

Types mirror spec §8 exactly (camelCase; `ProvenanceKind = 'fact'|'assumption'|'decision'`). Validators are hand-written guards returning `Result<T>` with one message per problem, no coercion, rejecting unknown `schemaVersion` and unknown `profile`/`client`/`kind` values. `ProjectProfile` may be partially filled; its `provenance` is `Record<string, string>` keyed by dotted path.

- [ ] **Step 4: Run tests and typecheck**

Run: `node --test test/schema.test.ts && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat: shared types and manifest/profile schemas"
```

### Task 3: Meta-discovery for this repository

**Files:**
- Create: `.agent-setup/project-profile.yaml`, `.agent-setup/facts.md`, `.agent-setup/assumptions.md`, `.agent-setup/decisions.md`, `.agent-setup/open-questions.md`, `.agent-setup/repository-analysis.md`, `.agent-setup/interview.log.jsonl`, `.gitignore` (add the managed lines), `test/meta-discovery.test.ts`

**Interfaces:**
- Consumes: `validateProfile` from Task 2.
- Produces: the repository's own committed profile, later re-derived by `analyze`/`install` in Task 19.

- [ ] **Step 1: Write the failing test** `test/meta-discovery.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { validateProfile } from '../src/schema.ts';

test('the meta profile validates and has provenance for every material leaf', () => {
  const profile = parse(readFileSync('.agent-setup/project-profile.yaml', 'utf8'));
  const r = validateProfile(profile);
  assert.equal(r.ok, true);
  for (const key of ['profile', 'product.purpose', 'platforms.kind', 'development.commands.test', 'security.auth.mechanism']) {
    assert.ok(profile.provenance[key], `missing provenance for ${key}`);
  }
});

test('profile is tracked and working data is ignored', () => {
  const ignore = readFileSync('.gitignore', 'utf8');
  assert.match(ignore, /\.agent-setup\/\*/);
  assert.match(ignore, /!\.agent-setup\/project-profile\.yaml/);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `node --test test/meta-discovery.test.ts`
Expected: FAIL, file missing.

- [ ] **Step 3: Author the meta-discovery files**

Fill the spec §8.1 shape with real answers for `repo-agent-setup`: profile `library`, primary client `opencode`, optional `claude`; purpose "install and maintain project-specific agent setups"; users = maintainers of small/medium OSS repos; success criteria from the brief's Definition of Done; non-goals and anti-goals copied from the design; canonical commands `npm test`, `npm run build`, `npx tsc --noEmit`; auth none; destructive actions = publish/force-push; evidence = test output + doctor. Give every material value a `F-*`/`A-*`/`D-*` id in `provenance`, and write the matching rows in the three markdown tables. `interview.log.jsonl` gets one line per answer with `{id,value,kind,rationale,at}`; `at` is fixed ISO text (no clock in tests).

- [ ] **Step 4: Run the test**

Run: `node --test test/meta-discovery.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add .agent-setup .gitignore test && git commit -m "docs: meta-discovery for repo-agent-setup itself"
```

### Task 4: Core safety — paths, atomic writes, hashing, secrets, plans

**Files:**
- Create: `src/core/paths.ts`, `src/core/fs-ops.ts`, `src/core/hash.ts`, `src/core/secrets.ts`, `src/core/plan.ts`, `src/core/errors.ts`, `test/core-paths.test.ts`, `test/core-plan.test.ts`, `test/helpers/temp.ts`

**Interfaces:**
- Produces: `assertManagedPath(targetRoot: string, relPath: string): void` (throws `OutsideManagedRootsError`), `resolveManaged(targetRoot, relPath): string`.
- Produces: `sha256(text: string): string` (hex), `hashFile(abs: string): Promise<string | null>`.
- Produces: `scanSecrets(text: string): SecretFinding[]` where `SecretFinding = {rule: string; line: number}`; `redact(text: string): string`.
- Produces: `type WriteOp = {kind:'write'; path:string; content:string} | {kind:'symlink'; path:string; target:string} | {kind:'remove'; path:string}`; `applyPlan(targetRoot, ops, {dryRun}): Promise<ApplyResult>`; `ApplyResult = {written:string[]; linked:string[]; removed:string[]}`.
- Produces: `readText(abs: string): Promise<string | null>` (null on ENOENT, throws on binary), `writeAtomic(abs, content)`.

- [ ] **Step 1: Write the failing tests**

```ts
// test/core-paths.test.ts
test('rejects traversal and absolute paths', () => {
  for (const p of ['../x', '/etc/passwd', '.agents/../../x', '.agents/skills/../../../x'])
    assert.throws(() => assertManagedPath('/repo', p), OutsideManagedRootsError);
});
test('rejects a symlinked directory that escapes the root', async () => {
  const root = await tempRepo(); await mkdir(`${root}/.agents`); await symlink('/tmp', `${root}/.agents/skills`);
  assert.throws(() => assertManagedPath(root, '.agents/skills/x/SKILL.md'), OutsideManagedRootsError);
});
test('accepts allowlisted paths only', () => {
  assertManagedPath('/repo', '.agents/skills/x/SKILL.md');
  assertManagedPath('/repo', 'docs/agents/setup.md');
  assert.throws(() => assertManagedPath('/repo', 'src/index.ts'), OutsideManagedRootsError);
});
```

```ts
// test/core-plan.test.ts
test('dry-run writes nothing', async () => {
  const root = await tempRepo();
  const res = await applyPlan(root, [{ kind: 'write', path: 'AGENTS.md', content: 'x' }], { dryRun: true });
  assert.deepEqual(res.written, ['AGENTS.md']);
  assert.equal(existsSync(`${root}/AGENTS.md`), false);
});
test('binary target is refused, not decoded', async () => {
  const root = await tempRepo(); await writeFile(`${root}/AGENTS.md`, Buffer.from([0, 255, 1]));
  await assert.rejects(applyPlan(root, [{ kind: 'write', path: 'AGENTS.md', content: 'x' }]), /binary|utf-8/i);
});
test('secret findings redact the value', () => {
  const text = 'token=ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  assert.deepEqual(scanSecrets(text).map((f) => f.rule), ['github-token']);
  assert.ok(!redact(text).includes('ghp_'));
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/core-paths.test.ts test/core-plan.test.ts`
Expected: FAIL, modules missing.

- [ ] **Step 3: Implement**

`paths.ts` keeps `MANAGED_ROOTS` as an exported constant (used by manifest and doctor), matches a path against it component-wise, and uses `realpath` on the deepest existing ancestor to reject symlink escapes (a not-yet-existing file resolves through its existing parent). `fs-ops.ts` writes `tmp-<pid>-<n>` then `rename`, preserves file mode, refuses content containing NUL or invalid UTF-8 by reading as Buffer and validating with `TextDecoder('utf-8', {fatal:true})`. `secrets.ts` uses conservative regexes: `ghp_`, `github_pat_`, `sk-ant-`, `sk-`, `AKIA[0-9A-Z]{16}`, `-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----`, `xox[baprs]-`, plus a generic `(?i)(api[_-]?key|token|secret|password)\s*[:=]\s*['"][^'"\s]{16,}`. `plan.ts` resolves + asserts every path before the first write, performs writes in sorted order, and returns the result; `dryRun` only resolves.

- [ ] **Step 4: Run tests and typecheck**

Run: `node --test test/core-paths.test.ts test/core-plan.test.ts && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core test && git commit -m "feat(core): managed paths, atomic writes, secret scanning"
```

### Task 5: Markdown blocks, JSONC ownership, symlinks

**Files:**
- Create: `src/core/markdown-blocks.ts`, `src/core/jsonc.ts`, `src/core/symlink.ts`, `test/markdown-blocks.test.ts`, `test/jsonc.test.ts`
- Modify: none

**Interfaces:**
- Produces: `BLOCK_BEGIN = '<!-- BEGIN:repo-agent-setup -->'`, `BLOCK_END = '<!-- END:repo-agent-setup -->'`; `readBlock(text): string | null`; `upsertBlock(text, body): {content: string; changed: boolean}`; `removeBlock(text): string`; `hasBlock(text): boolean`.
- Produces: `readOwnedKeys(text, keys: string[]): Record<string, unknown>`; `setOwnedKeys(text, entries: Record<string, unknown>): {content: string; changed: boolean}` (throws `JsoncConflictError` on parse failure); `canonical(value): string`.
- Produces: `ensureSymlink(absPath, target, {fallbackCopyFrom?}): Promise<'symlink'|'copy'>`, `readLink(absPath): Promise<string | null>`, `removeSymlink(absPath, expectedTarget): Promise<boolean>`.

- [ ] **Step 1: Write the failing tests**

```ts
test('upsert is idempotent and preserves surrounding text', () => {
  const before = '# Mine\n\nKeep me.\n';
  const once = upsertBlock(before, 'A').content;
  const twice = upsertBlock(once, 'A').content;
  assert.equal(once, twice);
  assert.ok(twice.startsWith('# Mine'));
  assert.ok(twice.includes('Keep me.'));
});
test('a marker inside a fenced code block is not our block', () => {
  const text = '```md\n<!-- BEGIN:repo-agent-setup -->\n```\n';
  assert.equal(hasBlock(text), false);
  assert.equal(readBlock(text), null);
});
test('CRLF files keep CRLF', () => {
  const out = upsertBlock('# A\r\n', 'B').content;
  assert.ok(out.includes('\r\n'));
  assert.ok(!/[^\r]\n/.test(out));
});
```

```ts
test('comments and unrelated keys survive', () => {
  const src = `{
  // keep this
  "model": "x/y",
  "mcp": { "servers": { "other": { "type": "remote", "url": "https://e.x/mcp" } } },
}`;
  const out = setOwnedKeys(src, { 'mcp.servers.context7': { type: 'remote', url: 'https://mcp.context7.com/mcp' } }).content;
  assert.match(out, /\/\/ keep this/);
  assert.match(out, /"model": "x\/y"/);
  assert.equal(JSON.parse(out.replace(/\/\/.*$/gm, '')).mcp.servers.other.type, 'remote');
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/markdown-blocks.test.ts test/jsonc.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

Block detection participates in a line scanner that tracks fences (```` ``` ```` and `~~~`); only a begin/end pair at line start outside fences counts, and two real blocks are an error (`DuplicateBlockError`). `upsertBlock` inserts `\n\n<begin>\n<body>\n<end>\n` at EOF when absent. JSONC uses `jsonc-parser`'s `parseTree`, `modify`, `applyEdits`; dotted keys address object members; a key whose current value differs and is not ours throws `JsoncConflictError` with a canonicalized diff. `symlink.ts` uses `lstat`/`readlink`, refuses to replace a real directory, and supports `fallbackCopyFrom` by copying a skill directory and returning `'copy'`.

- [ ] **Step 4: Run tests and typecheck**

Run: `node --test test/markdown-blocks.test.ts test/jsonc.test.ts && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core test && git commit -m "feat(core): managed blocks, JSONC edits, symlinks"
```

### Task 6: Profiles and detection

**Files:**
- Create: `profiles/minimal.yaml`, `profiles/web.yaml`, `profiles/mobile.yaml`, `profiles/backend.yaml`, `profiles/library.yaml`, `profiles/monorepo.yaml`, `profiles/custom.yaml`, `src/profiles/index.ts`, `test/profiles.test.ts`
- Modify: `src/types.ts` (add `DetectionRule`)

**Interfaces:**
- Produces: `loadProfiles(dir = 'profiles'): Promise<Map<ProfileId, ProfileSpec>>`, `proposeProfile(analysis: AnalysisResult, profiles: Map<ProfileId, ProfileSpec>): {profile: ProfileId; evidence: string[]}`.
- Consumes: `ProfileSpec`, `AnalysisResult` from Task 2.
- Creates `test/helpers/fixtures.ts` with `makeAnalysis(partial: Partial<AnalysisResult>): AnalysisResult` (all fields defaulted), extended by Task 7.

- [ ] **Step 1: Write the failing test** `test/profiles.test.ts`

```ts
test('all seven profiles load and agree with their filename id', async () => {
  const profiles = await loadProfiles();
  assert.deepEqual([...profiles.keys()].sort(), ['backend','custom','library','minimal','mobile','monorepo','web']);
  for (const [id, p] of profiles) assert.equal(p.id, id);
});
test('proposal uses detected evidence', async () => {
  const profiles = await loadProfiles();
  const analysis = makeAnalysis({ frameworks: [{ name: 'next', evidence: [] }], hasWorkspaces: false });
  assert.deepEqual(proposeProfile(analysis, profiles).profile, 'web');
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `node --test test/profiles.test.ts`
Expected: FAIL.

- [ ] **Step 3: Write the seven profile files and loader**

Each YAML has: `id`, `title`, `detection` (rules over analysis keys: `frameworks`, `hasWorkspaces`, `hasMobileNative`, `hasServer`, `published`, `empty`), `requiredSkills`, `optionalSkills` (id + `when` expression over profile facts), `mcpCandidates` (name, type, url/command, `reason`), `commands`, `evals`, `risks`, `requiredQuestions` (catalog ids). `web` requires `ui-system`/`api-contracts` when detected; `mobile` requires `mobile-architecture`; `backend` requires `api-contracts` + `database-migrations` when a DB exists; `library` requires `release`; `monorepo` adds `docs-sync`; `minimal` and `custom` require only the two mandatory skills. `custom` has empty detection and no optional skills.

- [ ] **Step 4: Run tests**

Run: `node --test test/profiles.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add profiles src test && git commit -m "feat: seven setup profiles with detection rules"
```

### Task 7: Analysis part 1 — stack, layout, commands, `analyze`

**Files:**
- Create: `src/analysis/index.ts`, `src/analysis/stack.ts`, `src/analysis/layout.ts`, `src/analysis/commands.ts`, `src/analysis/report.ts`, `test/analysis-stack.test.ts`, `test/helpers/fixtures.ts`
- Modify: `src/cli.ts` (wire `analyze`)

**Interfaces:**
- Produces: `analyze(root: string): Promise<AnalysisResult>` and `writeAnalysisReport(root, result): Promise<string>` (returns the markdown path).
- Extends `test/helpers/fixtures.ts` with `createFixture(name: 'next'|'expo'|'fastapi'|'monorepo'|'empty'|'contradictory'|'sensitive'|'existing'|'partial-setup', root): Promise<void>` building real minimal file trees, and `tempRepo()` from `test/helpers/temp.ts`.

- [ ] **Step 1: Write the failing test**

```ts
test('next fixture facts carry file evidence', async () => {
  const root = await tempRepo(); await createFixture('next', root);
  const a = await analyze(root);
  assert.equal(a.stack.languages[0]?.name, 'typescript');
  assert.ok(a.stack.frameworks.some((f) => f.name === 'next'));
  assert.equal(a.commands.test, 'pnpm test');
  const evidence = a.facts.find((f) => f.key === 'development.commands.test')?.evidence ?? [];
  assert.ok(evidence.some((e) => e.path === 'package.json'));
});
test('expo fixture is detected as mobile with native coupling', async () => {
  const root = await tempRepo(); await createFixture('expo', root);
  const a = await analyze(root);
  assert.equal(proposeProfile(a, await loadProfiles()).profile, 'mobile');
  assert.ok(a.layout.platformBoundaries.some((b) => b.kind === 'native-module'));
});
test('a pnpm workspace is a monorepo with package list', async () => {
  const root = await tempRepo(); await createFixture('monorepo', root);
  const a = await analyze(root);
  assert.deepEqual(a.layout.workspaces?.map((w) => w.path).sort(), ['apps/web', 'packages/core']);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `node --test test/analysis-stack.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement detectors**

`stack.ts`: read manifests only — `package.json` (name, scripts, deps, engines, `packageManager`), lockfiles, `tsconfig.json`, `pyproject.toml`/`requirements.txt`/`poetry.lock`, `go.mod`, `Cargo.toml`, `app.json`/`app.config.*` (Expo), `next.config.*`, `vite.config.*`, `tailwind.config.*`, `Dockerfile`, `.nvmrc`/`.node-version`/`.tool-versions`. Each fact records `Evidence`. `layout.ts`: top-level dirs with file counts, workspace globs from `pnpm-workspace.yaml`/`package.json workspaces`/`turbo.json`/`nx.json`, entrypoints (`src/main.*`, `app/`, `pages/`, `src/app/main.py`), platform boundaries (`ios/`, `android/`, `app/` + `expo-*`, `.web.*` files), generated dirs (`dist`, `.next`, `build`, `coverage`, `*.gen.*`) and ignored dirs (from `.gitignore`, names only). `commands.ts`: canonical commands from scripts + CI workflow `run:` lines; `testFocused` derived from test runner (vitest/jest/pytest/playwright), never invented. `report.ts` writes `repository-analysis.md` with tables and evidence columns. Wire `analyze [target] [--json]` in the CLI.

- [ ] **Step 4: Run tests**

Run: `node --test test/analysis-stack.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(analysis): detect stack, layout, and canonical commands"
```

### Task 8: Analysis part 2 — contracts, security, existing setup, contradictions

**Files:**
- Create: `src/analysis/contracts.ts`, `src/analysis/security.ts`, `src/analysis/agents.ts`, `src/analysis/contradictions.ts`, `src/analysis/risks.ts`, `test/analysis-contracts.test.ts`, `test/analysis-contradictions.test.ts`, `test/analysis-security.test.ts`
- Modify: `src/analysis/index.ts`

**Interfaces:**
- Produces: `ContractFacts { kind:'http'|'rpc'|'graphql'|'events'|'library'; name:string; path:string }[]`, `SecurityFacts { auth: {mechanism:string|null; provider:string|null}; roles:string[]; riskyMutations:string[]; sensitiveEnvKeys:string[] }`, `ExistingAgentSetup`, `Contradiction { id:string; statement:string; evidence:Evidence[]; severity:'warn'|'error' }`.
- Consumes: `Evidence`, `Fact`.

- [ ] **Step 1: Write the failing tests**

```ts
test('detects route tree, auth library, and migration dir', async () => {
  const root = await tempRepo(); await createFixture('fastapi', root);
  const a = await analyze(root);
  assert.ok(a.contracts.some((c) => c.kind === 'http' && c.path === 'app/main.py'));
  assert.equal(a.security.auth.mechanism, 'jwt');
  assert.equal(a.contracts.some((c) => c.kind === 'rpc'), false);
});
test('reports documentation contradictions with both sides', async () => {
  const root = await tempRepo(); await createFixture('contradictory', root);
  const a = await analyze(root);
  const ids = a.contradictions.map((c) => c.id);
  assert.ok(ids.includes('package-manager-mismatch'));
  assert.ok(ids.includes('missing-declared-script'));
  for (const c of a.contradictions) assert.ok(c.evidence.length >= 2);
});
test('sensitive fixture never leaks env values', async () => {
  const root = await tempRepo(); await createFixture('sensitive', root);
  const a = await analyze(root);
  const json = JSON.stringify(a);
  assert.ok(!json.includes('sk-ant-REALVALUE'));
  assert.ok(a.security.sensitiveEnvKeys.includes('STRIPE_SECRET_KEY'));
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/analysis-contracts.test.ts test/analysis-contradictions.test.ts test/analysis-security.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

`contracts.ts` recognizes trpc routers, OpenAPI/GraphQL schema files, route directories (`app/**/route.ts`, `pages/api`, FastAPI routers), event emitters/subscriptions, and `exports` maps of a library. `security.ts` recognizes NextAuth/Auth.js, Clerk, Lucia, passport, Django/FastAPI auth deps, role enums/scopes, tenant ownership columns, and destructive routes (`DELETE`, `publish`, `deploy`, `printer`, `reboot`); `.env.example` contributes **key names only** — never parse other env files. `agents.ts` inventories `AGENTS.md`, `CLAUDE.md`, `.agents/skills`, `.opencode/{agents,commands}`, `.claude/{skills,agents}`, `.cursor/rules`, `.codex`, MCP configs, and Superpowers. `contradictions.ts` checks: docs package manager vs lockfile, declared script vs CI command, documented runtime vs `engines`/`.nvmrc`, documented auth vs code, "no X" claim vs detected X, README test command vs scripts. `risks.ts` merges profile risks with detected ones (destructive endpoints, missing migrations, secrets in tracked files by name only).

- [ ] **Step 4: Run tests**

Run: `node --test test/analysis-*.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(analysis): contracts, security, existing agents, contradictions"
```

### Task 9: Discovery — catalog, expression evaluator, state, confidence, `discover`/`answer`

**Files:**
- Create: `src/discovery/catalog.yaml`, `src/discovery/catalog.ts`, `src/discovery/expr.ts`, `src/discovery/state.ts`, `src/discovery/confidence.ts`, `src/discovery/validate-answer.ts`, `src/discovery/brief.ts`, `src/discovery/fallback.ts`, `test/discovery.test.ts`, `test/expr.test.ts`
- Modify: `src/cli.ts` (`discover`, `answer`)

**Interfaces:**
- Produces: `loadCatalog(): Question[]`; `applicableQuestions(catalog, {profile, facts}): Question[]`; `evaluate(expr: string, scope: Record<string, unknown>): boolean`.
- Produces: `loadDiscovery(root): Promise<DiscoveryState | null>`; `saveDiscovery(root, state)`; `writeDiscoveryDocs(root, state, analysis): Promise<void>` (writes `facts.md`, `assumptions.md`, `decisions.md`, `open-questions.md`, `discovery-brief.md`); `recordAnswer(root, analysis, question, raw: string, opts): Promise<{state: DiscoveryState; rejected?: string[]}>`.
- Produces: `computeConfidence(questions, state): {overall: number; missing: string[]}`; `buildBrief(analysis, state, questions): string`; `runFallbackInterview(io, questions, state, onAnswer): Promise<number>`.
- Produces: `REQUIRED_FIRST_QUESTION` constant (client question, verbatim from spec §7).
- CLI: `discover [target] [--status|--fallback] [--json]`, `answer [target] --id <Q-ID> (--value <v>|--json <v>|--file <path>) [--kind] [--rationale]`.

- [ ] **Step 1: Write the failing tests**

```ts
test('the first question is the client question, verbatim', async () => {
  const root = await tempRepo(); await createFixture('next', root);
  const brief = buildBrief(await analyze(root), emptyState(), await loadCatalog());
  assert.ok(brief.includes('Which agent client should be the primary client for this project, and which additional clients should be supported optionally?'));
});
test('questions are filtered by profile and facts', async () => {
  const qs = applicableQuestions(await loadCatalog(), { profile: 'library', facts: { 'platforms.kind': 'library' } });
  assert.equal(qs.some((q) => q.id === 'M-01'), false); // mobile-only
  assert.equal(qs.some((q) => q.id === 'C-01'), true);  // client question
});
test('a path answer must exist in the repository', async () => {
  const root = await tempRepo(); await createFixture('next', root);
  const r = await recordAnswer(root, await analyze(root), pathQuestion, 'src/does-not-exist', { rationale: 'x' });
  assert.match(r.rejected?.join() ?? '', /does not exist/);
});
test('confidence blocks until required questions are answered', () => {
  const { overall, missing } = computeConfidence(questions, stateWithOneAnswer);
  assert.ok(overall < 0.8 && missing.length > 0);
});
test('answer log is append-only', async () => {
  const root = await tempRepo(); await createFixture('next', root);
  await recordAnswer(root, await analyze(root), q1, 'yes', { rationale: 'r' });
  await recordAnswer(root, await analyze(root), q2, 'yes', { rationale: 'r' });
  assert.equal(readFileSync(`${root}/.agent-setup/interview.log.jsonl`, 'utf8').trim().split('\n').length, 2);
});
test('discovery writes the full working set', async () => {
  const root = await tempRepo(); await createFixture('next', root);
  const state = await runDiscover(root, { json: true });
  for (const f of ['project-profile.yaml','facts.md','assumptions.md','decisions.md','open-questions.md','repository-analysis.md','discovery-brief.md'])
    assert.ok(existsSync(`${root}/.agent-setup/${f}`), f);
  assert.ok(state.openQuestions.length > 0);
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/discovery.test.ts test/expr.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

`catalog.yaml` covers every section from spec §3.3 with typed values, weights, profile filters, `when` clauses, `answeredBy` keys, validators, and follow-ups (about 45 questions; ids prefixed `C-`, `P-`, `X-`, `A-`, `S-`, `V-`, `G-`). `expr.ts` supports only `==`, `!=`, `in`, `not in`, `exists`, `not exists`, `&&`, `||`, parentheses, string/number/bool literals, and dotted identifiers — a recursive-descent parser, no `eval`. `state.ts` writes `project-profile.yaml` from answers plus facts while preserving provenance: every set value records the answer id or `F-*`. `validate-answer.ts` enforces `ValueSpec` (paths resolve inside root, commands match a declared script/binary, enum canonicalization, list length). `confidence.ts` = weighted answered/required with a 0.15 penalty per unresolved contradiction, clamped [0,1]. `brief.ts` emits the conductor brief: rules (one question at a time, never ask what facts answer, probe contradictions, record rationale), the exact `answer` command with placeholders, and the remaining question list with `why`. `fallback.ts` is the readline interview over the same catalog.

- [ ] **Step 4: Run tests**

Run: `node --test test/discovery.test.ts test/expr.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(discovery): typed catalog, confidence, conductor brief, answer recording"
```

### Task 10: Template renderer, `AGENTS.md`, docs

**Files:**
- Create: `src/core/render.ts`, `src/generate/blocks/agents-md.md`, `src/generate/blocks/agents-md-nested.md`, `src/generate/blocks/docs-architecture.md`, `src/generate/blocks/docs-verification.md`, `src/generate/blocks/docs-setup.md`, `src/generate/agents-md.ts`, `src/generate/docs.ts`, `test/render.test.ts`, `test/generate-agents-md.test.ts`, `test/helpers/ready.ts`
- Modify: none

**Interfaces:**
- Produces: `render(template: string, vars: Record<string, unknown>): string` supporting `{{name}}`, `{{#if name}}…{{/if}}`, `{{#each items}}…{{this}}…{{/each}}`; unknown names throw `MissingVariableError`.
- Produces: `generateAgentsMd(profile: ProjectProfile, analysis: AnalysisResult): string` (the block body only), `generateDocs(profile, analysis): Artifact[]`, `generateNestedInstructions(profile, analysis): Artifact[]`.

- [ ] **Step 1: Write the failing tests**

```ts
test('render supports conditionals and loops, and rejects unknown names', () => {
  assert.equal(render('{{#if a}}Y{{/if}}{{#each xs}}{{this}},{{/each}}', { a: true, xs: ['a','b'] }), 'Y a,b,'.replace(' ', ''));
  assert.throws(() => render('{{nope}}', {}), MissingVariableError);
});
test('AGENTS.md is concise, sectioned, and cites real paths', async () => {
  const { profile, analysis } = await readyFixture('next');
  const md = generateAgentsMd(profile, analysis);
  assert.ok(md.split('\n').length <= 120);
  for (const heading of ['Purpose','Source of truth','Repository map','Boundaries','Commands','Security','Verification']) {
    assert.match(md, new RegExp(`^## ${heading}`, 'm'));
  }
  assert.match(md, /apps\/web/);
  assert.doesNotMatch(md, /\{\{|\}\}/);
});
test('docs artifacts explain verification and ownership', async () => {
  const { profile, analysis } = await readyFixture('next');
  const docs = generateDocs(profile, analysis);
  assert.deepEqual(docs.map((d) => d.path).sort(), ['docs/agents/architecture.md','docs/agents/setup.md','docs/agents/verification.md']);
  assert.match(docs.find((d) => d.path.endsWith('verification.md'))!.content, /pnpm test/);
});
test('nested instructions exist only for owned workspace areas and stay short', async () => {
  const { profile, analysis } = await readyFixture('monorepo');
  const nested = generateNestedInstructions(profile, analysis);
  assert.ok(nested.length >= 1);
  for (const n of nested) {
    assert.match(n.path, /^apps\/[^/]+\/AGENTS\.md$/);
    assert.ok(n.content.split('\n').length <= 40);
  }
  assert.equal(generateNestedInstructions(profileFor('web'), webAnalysis()).length, 0);
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/render.test.ts test/generate-agents-md.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

`render.ts` is a ~70-line scanner with escaping of `{{` via `\{{`. `agents-md.ts` builds vars from the profile (purpose, map rows, boundaries, commands with safety marks, security invariants, contribution, skills, top contradictions/assumptions) and renders `agents-md.md`; it truncates contradiction/assumption lists at 3 and throws `TooLongError` above 120 lines instead of silently cutting. `docs.ts` renders the three docs from the same vars, with verification listing CI parity, targeted commands, evidence requirements, and prohibited broad commands. `generateNestedInstructions` emits a ≤40-line managed block per workspace area that has both an owner and at least one boundary rule in the profile (`apps/*`), never for single-app profiles. `test/helpers/ready.ts` adds `readyFixture(name)` returning `{root, profile, analysis, specs}`, and `profileFor(id)` / `webAnalysis()` helpers.

- [ ] **Step 4: Run tests**

Run: `node --test test/render.test.ts test/generate-agents-md.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(generate): renderer, AGENTS.md and docs"
```

### Task 11: Skill generator and per-skill evaluations

**Files:**
- Create: `src/generate/skills.ts`, `src/generate/skills/{codebase-context,verification,ui-system,api-contracts,auth-and-permissions,database-migrations,mobile-architecture,mobile-api-auth,realtime-and-offline,security-review,printer-control-safety,docs-sync,release,triage}.md`, `src/generate/evals.ts`, `test/generate-skills.test.ts`, `test/generate-evals.test.ts`, `test/helpers/skill.ts`

**Interfaces:**
- Produces: `selectSkills(profile: ProjectProfile, analysis: AnalysisResult, specs: Map<ProfileId, ProfileSpec>): SkillSelection[]` where `SkillSelection = {id:string; source:'builtin'|'profile'|'user'; reason:string}`.
- Produces: `generateSkill(id, profile, analysis, selection): Artifact[]` (SKILL.md + `references/*.md` when the template names them), `generateEvalCase(selection, profile): Artifact`.
- Produces: `assetsDir(): string` resolving the shipped `src/generate/skills` directory (and `dist/assets/skills` after build).

- [ ] **Step 1: Write the failing tests**

```ts
test('every project gets the two mandatory skills, web adds domain skills', async () => {
  const { profile, analysis, specs } = await readyFixture('next');
  const ids = selectSkills(profile, analysis, specs).map((s) => s.id);
  assert.deepEqual(ids.slice(0, 2), ['codebase-context', 'verification']);
  assert.ok(ids.includes('ui-system') && ids.includes('api-contracts'));
});
test('skill frontmatter and body follow the contract', async () => {
  const { profile, analysis, specs } = await readyFixture('next');
  for (const sel of selectSkills(profile, analysis, specs)) {
    const [skill] = generateSkill(sel.id, profile, analysis, sel);
    const text = skill.content;
    assert.match(text, /^---\nname: [a-z0-9-]+\ndescription: Use when .+\n---\n/);
    assert.ok(text.split('\n')[2]!.length <= 520);
    for (const h of ['Core Principle','When to Use','When Not to Use','Workflow','Quick Reference','Common Mistakes','Stop Conditions']) {
      assert.match(text, new RegExp(`^## ${h}`, 'm'));
    }
    assert.doesNotMatch(text, /Homarr|Mantine|tRPC/);
  }
});
test('every skill path and reference exists in the profile or on disk', async () => {
  const { profile, analysis, specs, root } = await readyFixture('next');
  for (const sel of selectSkills(profile, analysis, specs)) {
    for (const art of generateSkill(sel.id, profile, analysis, sel)) {
      for (const p of referencedPaths(art.content)) {
        assert.ok(p.startsWith('references/') || existsSync(`${root}/${p}`), `${sel.id}: ${p}`);
      }
    }
  }
});
test('each skill gets an evaluation with trigger and application cases', async () => {
  const { profile, analysis, specs } = await readyFixture('next');
  for (const sel of selectSkills(profile, analysis, specs)) {
    const ev = parse(generateEvalCase(sel, profile).content);
    assert.equal(ev.skill, sel.id);
    assert.ok(ev.cases.some((c: any) => c.type === 'trigger'));
    assert.ok(ev.cases.some((c: any) => c.type === 'application'));
    if (['verification','security-review'].includes(sel.id)) assert.ok(ev.cases.some((c: any) => c.type === 'pressure'));
  }
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/generate-skills.test.ts test/generate-evals.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

Each skill template is Markdown with `{{}}` placeholders. `codebase-context` renders the real map, seams, contracts, platform boundaries, and pitfalls; `verification` renders exact commands, CI checks, evidence rules, prohibited broad commands, and honest acceptance criteria. Domain templates stay pattern-only until their `when` matched; every statement has a profile value behind it, and `references/*.md` are emitted only when the body links them (paths computed from analysis: e.g. `references/architecture.md`, `references/api.md`, `references/security.md`, `references/checklist.md`). `description` is composed as `Use when <project nouns + triggers>` and asserted ≤500. User-requested skills come from `profile.agents.desiredSkills` structured answers; missing answers reject at `answer` time (Task 9), so the generator only formats confirmed data. `evals.ts` writes `docs/agents/evals/<id>.yaml` with trigger/retrieval/application cases and a pressure case for discipline skills.

- [ ] **Step 4: Run tests**

Run: `node --test test/generate-skills.test.ts test/generate-evals.test.ts && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(generate): project-specific skills and evaluations"
```

### Task 12: Reviewer, commands, standalone validator, adapters, MCP

**Files:**
- Create: `src/generate/reviewer.ts`, `src/generate/commands.ts`, `src/generate/validator-script.ts`, `src/generate/adapters/opencode.ts`, `src/generate/adapters/claude.ts`, `src/generate/adapters/codex.ts`, `src/generate/adapters/cursor.ts`, `src/generate/mcp.ts`, `src/templates/validate-agent-setup.mjs`, `test/generate-reviewer.test.ts`, `test/generate-adapters.test.ts`, `test/validator-script.test.ts`, `test/helpers/parse.ts`

**Interfaces:**
- Produces: `generateReviewer(client: ClientId, profile): Artifact | null`; `generateCommands(selected: string[], profile): Artifact[]`; `generateValidatorScript(): Artifact` (path `scripts/validate-agent-setup.mjs`, content copied from shipped template); `generateAdapter(client, ctx): Artifact[]`; `generateMcp(profile, enabled: McpEntry[]): Artifact`; `generateMcpFallback(entries: McpEntry[]): string` (Markdown appended to `docs/agents/setup.md` in Task 13).
- Consumes: `Artifact` from Task 2.
- Test helpers: `test/helpers/parse.ts` (`parseFrontmatter`, `parseJsonc`), `test/helpers/exec.ts` (`runValidator(root)`, `runCli(root, args)` spawning `node src/bin.ts` with `cwd: root`).

- [ ] **Step 1: Write the failing tests**

```ts
test('opencode reviewer is read-only', () => {
  const a = generateReviewer('opencode', profileFixture())!;
  const fm = parseFrontmatter(a.content);
  assert.equal(fm.mode, 'subagent');
  assert.deepEqual(fm.permissions, [
    { action: 'edit', resource: '*', effect: 'deny' },
    { action: 'shell', resource: '*', effect: 'deny' },
  ]);
});
test('claude reviewer only gets read tools', () => {
  const fm = parseFrontmatter(generateReviewer('claude', profileFixture())!.content);
  assert.equal(fm.tools, 'Read, Grep, Glob');
  assert.equal(fm.name, 'reviewer');
});
test('commands reference skills instead of restating rules', () => {
  const cmds = generateCommands(['plan-feature','verify-change','review-change','update-agent-setup'], profileFixture());
  assert.deepEqual(cmds.map((c) => c.path).sort(), ['.opencode/commands/plan-feature.md','.opencode/commands/review-change.md','.opencode/commands/update-agent-setup.md','.opencode/commands/verify-change.md']);
  for (const c of cmds) {
    const body = c.content.split('---').slice(2).join('---');
    assert.match(body, /codebase-context|verification|reviewer/);
  }
});
test('opencode MCP config is keyless and correctly shaped', () => {
  const art = generateMcp(profileFixture(), [{ name: 'context7', type: 'remote', url: 'https://mcp.context7.com/mcp' }]);
  const cfg = parseJsonc(art.content);
  assert.equal(cfg.mcp.servers.context7.type, 'remote');
  assert.equal(cfg.mcp.servers.context7.oauth, undefined);
  assert.doesNotMatch(art.content, /apiKey|token/i);
  assert.match(generateMcpFallback([{ name: 'context7', type: 'remote', url: 'https://mcp.context7.com/mcp' }]), /sign in|Markdown|docs/i);
});
test('the standalone validator accepts a healthy tree and rejects a broken one', async () => {
  const root = await generatedFixture();
  assert.equal(await runValidator(root), 0);
  rmSync(`${root}/.agents/skills/verification`, { recursive: true });
  assert.equal(await runValidator(root), 1);
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/generate-reviewer.test.ts test/generate-adapters.test.ts test/validator-script.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

Reviewer body: severity-ordered findings with file:line, checklist (correctness, regressions, security, auth/permissions, contracts, destructive actions, test evidence, AGENTS.md violations, unsupported claims), "state what you did not verify". Commands: `plan-feature` (`agent: plan`), `verify-change`, `review-change` (shell block `git diff --stat && git diff`, then reviewer), `update-agent-setup`. Claude adapter links each skill id into `.claude/skills/<id>` (relative `../../../.agents/skills/<id>`), writes the `CLAUDE.md` managed block with `@AGENTS.md`, and the reviewer agent. Codex: `docs/agents/codex.md` only; global MCP refused without `--global`. Cursor: one `.mdc` pointer rule with `alwaysApply: false` frontmatter. Validator script is dependency-free ESM using only `node:fs`/`node:path`/`node:crypto`, checks the spec §9.8 list, prints `ok/warn/error` lines, exit 1 on error.

- [ ] **Step 4: Run tests**

Run: `node --test test/generate-reviewer.test.ts test/generate-adapters.test.ts test/validator-script.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(generate): reviewer, commands, adapters, MCP, validator script"
```

### Task 13: Install orchestrator, plan, dry-run, manifest

**Files:**
- Create: `src/manifest/read-write.ts`, `src/manifest/reconcile.ts`, `src/install/index.ts`, `src/generate/index.ts`, `test/install.test.ts`, `test/idempotency.test.ts`
- Modify: `src/cli.ts` (`plan`, `install`), `test/helpers/ready.ts` (add `readyRepo(name)` → fixture + complete profile), `test/helpers/temp.ts` (add `treeHash`, `changedFiles`, `hashOf`)

**Interfaces:**
- Produces: `planArtifacts(profile, analysis, opts): Artifact[]`; `reconcile(artifacts, manifest, disk, opts): {writes: WriteOp[]; entries: ReconcileEntry[]; conflicts: ReconcileEntry[]}`; `runInstall(root, opts): Promise<InstallResult>`; `readManifest(root)`, `writeManifest(root, m)`.
- Produces: `ReconcileAction = 'unchanged'|'update'|'user-modified'|'conflict'|'missing'|'added'|'adopt'|'retired'`; `InstallResult = {status:'ok'|'needs-attention'; changed:string[]; conflicts:ReconcileEntry[]; questions:string[]}`.

- [ ] **Step 1: Write the failing tests**

```ts
test('install writes only allowlisted paths and a manifest', async () => {
  const root = await readyRepo('next');
  const res = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  assert.equal(res.status, 'ok');
  for (const p of changedFiles(root)) assertManagedPath(root, p);
  assert.equal(json(await readManifest(root)).profile, 'web');
  assert.ok(existsSync(`${root}/AGENTS.md`));
  assert.ok(existsSync(`${root}/.agent-setup/project-profile.yaml`));
});
test('dry-run performs no writes', async () => {
  const root = await readyRepo('next'); const before = treeHash(root);
  await runInstall(root, { profile: 'web', dryRun: true, yes: true, client: 'opencode' });
  assert.equal(treeHash(root), before);
});
test('second install is a no-op with identical manifest', async () => {
  const root = await readyRepo('next');
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  const first = readManifestText(root);
  const res = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  assert.deepEqual(res.changed, []);
  assert.equal(readManifestText(root), first);
});
test('--yes without a complete profile exits 3 and lists missing ids', async () => {
  const root = await readyRepo('next');
  await assert.rejects(runInstall(root, { profile: 'web', client: 'opencode', yes: true }), (e: any) => e.code === 3 && /P-0/.test(e.message));
});
test('user edits outside the block survive re-install', async () => {
  const root = await readyRepo('next');
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  appendFileSync(`${root}/AGENTS.md`, '\nMy own note.\n');
  const res = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  assert.equal(res.status, 'ok');
  assert.match(readFileSync(`${root}/AGENTS.md`, 'utf8'), /My own note\./);
});
test('an existing AGENTS.md without our block is appended to, not replaced', async () => {
  const root = await readyRepo('next');
  writeFileSync(`${root}/AGENTS.md`, '# House rules\n\nBe kind.\n');
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  const text = readFileSync(`${root}/AGENTS.md`, 'utf8');
  assert.ok(text.startsWith('# House rules'));
  assert.match(text, /BEGIN:repo-agent-setup/);
});
test('a colliding user skill is reported, and --adopt leaves it unmanaged', async () => {
  const root = await readyRepo('next');
  await mkdir(`${root}/.agents/skills/verification`, { recursive: true });
  writeFileSync(`${root}/.agents/skills/verification/SKILL.md`, '---\nname: verification\ndescription: Use when mine\n---\nmine\n');
  const blocked = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false, adopt: false });
  assert.equal(blocked.status, 'needs-attention');
  assert.ok(blocked.conflicts.some((c) => c.path === '.agents/skills/verification'));
  const adopted = await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false, adopt: true });
  assert.equal(adopted.status, 'ok');
  assert.match(readFileSync(`${root}/.agents/skills/verification/SKILL.md`, 'utf8'), /mine/);
  assert.equal((await readManifest(root))!.files.some((f) => f.path.startsWith('.agents/skills/verification')), false);
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/install.test.ts test/idempotency.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

`runInstall`: analyze (or reuse cached analysis from `.agent-setup`), resolve profile (arg or confirmed proposal), require confidence ≥0.8 and no accepted contradictions for `--yes`, build artifacts, reconcile, print the plan (new/updated/conflict/unchanged with reasons), apply (writing `AGENTS.md`/`CLAUDE.md`/nested blocks via `upsertBlock`, `opencode.jsonc` via `setOwnedKeys`, everything else whole-file), ensure symlinks, write `.gitignore` block, then manifest last. `docs/agents/setup.md` gets `generateMcpFallback(entries)` appended after docs generation. Manifest files record hash of the managed content only; `generatedAt` changes only when something else changed. `plan` prints the same without writes. Install composes adapters from `generateAdapter` and refuses `codex` global MCP without `--global`.

- [ ] **Step 4: Run tests**

Run: `node --test test/install.test.ts test/idempotency.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(install): orchestration, reconciliation, manifest, dry-run"
```

### Task 14: Doctor

**Files:**
- Create: `src/doctor/index.ts`, `src/doctor/checks.ts`, `src/doctor/fix.ts`, `test/doctor.test.ts`
- Modify: `src/cli.ts` (`doctor`, exit 3 when errors), `test/helpers/ready.ts` (add `readyInstalled(client?)`)

**Interfaces:**
- Produces: `diagnose(root, opts): Promise<Diagnostic[]>`; `fix(root, diagnostics): Promise<string[]>`; `formatDiagnostics(ds, {json}): string`.
- Consumes: `Diagnostic` from Task 2, `validateManifest` from Task 2, `AnalyzeResult` optionally via `--deep`.

- [ ] **Step 1: Write the failing tests**

```ts
test('a healthy install reports no errors', async () => {
  const root = await readyInstalled();
  const ds = await diagnose(root, {});
  assert.deepEqual(ds.filter((d) => d.severity === 'error'), []);
});
test('missing skill directory and broken reference are errors', async () => {
  const root = await readyInstalled();
  rmSync(`${root}/.agents/skills/verification`, { recursive: true });
  appendFileSync(`${root}/.agents/skills/codebase-context/SKILL.md`, '\n[ref](references/nope.md)\n');
  const ids = (await diagnose(root, {})).filter((d) => d.severity === 'error').map((d) => d.id);
  assert.ok(ids.includes('skill-missing'));
  assert.ok(ids.includes('skill-reference-missing'));
});
test('a manifest entry outside managed roots is an error', async () => {
  const root = await readyInstalled();
  const m = JSON.parse(readFileSync(`${root}/.agent-setup-manifest.json`, 'utf8'));
  m.files.push({ path: 'src/index.ts', kind: 'file', hash: 'sha256:00', template: 'x' });
  writeFileSync(`${root}/.agent-setup-manifest.json`, JSON.stringify(m));
  assert.ok((await diagnose(root, {})).some((d) => d.id === 'manifest-outside-roots'));
});
test('a secret in a generated file is an error that never prints the value', async () => {
  const root = await readyInstalled();
  appendFileSync(`${root}/docs/agents/setup.md`, '\nkey sk-ant-api03-REALSECRETVALUE\n');
  const d = (await diagnose(root, {})).find((x) => x.id === 'secret-detected')!;
  assert.ok(d); assert.ok(!d.message.includes('REALSECRETVALUE'));
});
test('--fix restores a missing symlink and removes stale proposals', async () => {
  const root = await readyInstalled('claude');
  rmSync(`${root}/.claude/skills/verification`);
  writeFileSync(`${root}/AGENTS.md.agent-setup-new`, 'x');
  await fix(root, await diagnose(root, {}));
  assert.ok(lstatSync(`${root}/.claude/skills/verification`).isSymbolicLink());
  assert.equal(existsSync(`${root}/AGENTS.md.agent-setup-new`), false);
});
test('a skill without an eval case file is an error (design 8.4)', async () => {
  const root = await readyInstalled();
  rmSync(`${root}/docs/agents/evals/verification.yaml`);
  assert.ok((await diagnose(root, {})).some((d) => d.id === 'skill-eval-missing' && d.severity === 'error'));
});
```

- [ ] **Step 2: Run and watch them fail**

Run: `node --test test/doctor.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

One function per check in `checks.ts` (spec §12 table): manifest, files, hashes, allowlist, JSONC shape + MCP shape, skill frontmatter/ids/references, per-skill eval presence, symlinks, reviewer permissions, secrets, gitignore, profile completeness/provenance, evidence freshness, contradictions, setup version, adopted entries, boundary drift. Each returns `Diagnostic[]` with stable ids. `--fix` only the safe set; everything else prints a repair command. `doctor --json` emits `{status, errors, warnings, infos, diagnostics}`; the CLI returns 3 when any error exists.

- [ ] **Step 4: Run tests**

Run: `node --test test/doctor.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(doctor): deterministic checks and safe repairs"
```

### Task 15: Update

**Files:**
- Create: `src/update/index.ts`, `test/update.test.ts`
- Modify: `src/cli.ts` (`update`)

**Interfaces:**
- Produces: `runUpdate(root, opts): Promise<InstallResult & {proposals:string[]; retired:string[]}>`.
- Consumes: `reconcile`, `runInstall`, `readManifest`.

- [ ] **Step 1: Write the failing tests**

```ts
test('unchanged files are updated when the template changes', async () => {
  const root = await readyInstalled();
  const res = await runUpdate(root, { forceTemplates: { '.opencode/agents/reviewer.md': 'changed' } });
  assert.ok(res.changed.includes('.opencode/agents/reviewer.md'));
});
test('a modified file is kept and a proposal is written', async () => {
  const root = await readyInstalled();
  appendFileSync(`${root}/docs/agents/architecture.md`, '\nlocal edit\n');
  const res = await runUpdate(root, { forceTemplates: { 'docs/agents/architecture.md': 'new' } });
  assert.ok(res.conflicts.some((c) => c.path === 'docs/agents/architecture.md'));
  assert.ok(existsSync(`${root}/docs/agents/architecture.md.agent-setup-new`));
  assert.match(readFileSync(`${root}/docs/agents/architecture.md`, 'utf8'), /local edit/);
});
test('dry-run update writes nothing', async () => {
  const root = await readyInstalled();
  const before = treeHash(root);
  await runUpdate(root, { dryRun: true, forceTemplates: { 'docs/agents/setup.md': 'new' } });
  assert.equal(treeHash(root), before);
});
test('--prune deletes only retired unmodified artifacts', async () => {
  const root = await readyInstalled();
  const m = JSON.parse(readFileSync(`${root}/.agent-setup-manifest.json`, 'utf8'));
  m.files.push({ path: '.agents/skills/old-skill/SKILL.md', kind: 'file', hash: hashOf('old'), template: 'old' });
  writeFileSync(`${root}/.agent-setup-manifest.json`, JSON.stringify(m));
  mkdirSync(`${root}/.agents/skills/old-skill`, { recursive: true });
  writeFileSync(`${root}/.agents/skills/old-skill/SKILL.md`, 'old');
  const res = await runUpdate(root, { prune: true });
  assert.ok(res.retired.includes('.agents/skills/old-skill/SKILL.md'));
  assert.equal(existsSync(`${root}/.agents/skills/old-skill/SKILL.md`), false);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `node --test test/update.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

`runUpdate` = analyze + load profile + regenerate + reconcile with `mode: 'update'`, where `forceTemplates` is a test-only injection point for template content (documented as such). Retired artifacts are computed as manifest entries absent from the new plan; delete only when the hash matches and `--prune`; report otherwise. Proposals use `<path>.agent-setup-new`; `--force` backs up then overwrites, after typed confirmation or `--confirm-token`.

- [ ] **Step 4: Run tests**

Run: `node --test test/update.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(update): template updates, conflicts, pruning"
```

### Task 16: Remove

**Files:**
- Create: `src/remove/index.ts`, `test/remove.test.ts`
- Modify: `src/cli.ts` (`remove`)

**Interfaces:**
- Produces: `runRemove(root, opts: {dryRun?, yes?, purgeAnalysis?, purgeProfile?, force?}): Promise<{removed:string[]; kept:string[]; warnings:string[]}>`.

- [ ] **Step 1: Write the failing tests**

```ts
test('removes managed files and restores the tree', async () => {
  const root = await readyRepo('next'); const before = treeHash(root);
  await runInstall(root, { profile: 'web', client: 'opencode', yes: true, mcp: false });
  const res = await runRemove(root, { yes: true, purgeAnalysis: true, purgeProfile: true });
  assert.ok(res.removed.includes('AGENTS.md'));
  assert.equal(treeHash(root), before);
});
test('keeps user-modified files and unrelated files', async () => {
  const root = await readyInstalled();
  appendFileSync(`${root}/AGENTS.md`, '\nnote\n');
  writeFileSync(`${root}/src/user.ts`, 'export {}\n');
  const res = await runRemove(root, { yes: true });
  assert.ok(res.kept.includes('AGENTS.md'));
  assert.ok(existsSync(`${root}/src/user.ts`));
});
test('removes our block from a shared file and leaves the rest', async () => {
  const root = await readyInstalled();
  writeFileSync(`${root}/AGENTS.md`, `# Mine\n\n<!-- BEGIN:repo-agent-setup -->\nx\n<!-- END:repo-agent-setup -->\n`);
  await runRemove(root, { yes: true });
  assert.equal(readFileSync(`${root}/AGENTS.md`, 'utf8').trim(), '# Mine');
});
test('symlinks are removed only when they point at the recorded target', async () => {
  const root = await readyInstalled('claude');
  rmSync(`${root}/.claude/skills/verification`, { force: true });
  symlink('/elsewhere', `${root}/.claude/skills/verification`);
  const res = await runRemove(root, { yes: true });
  assert.ok(existsSync(`${root}/.claude/skills/verification`));
  assert.ok(res.warnings.some((w) => w.includes('verification')));
});
test('--purge-analysis keeps the profile unless --purge-profile is given', async () => {
  const root = await readyInstalled();
  await runRemove(root, { yes: true, purgeAnalysis: true });
  assert.ok(existsSync(`${root}/.agent-setup/project-profile.yaml`));
  assert.equal(existsSync(`${root}/.agent-setup/facts.md`), false);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `node --test test/remove.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

Process files in reverse sorted order; whole files only when hash matches; block files via `removeBlock`; symlinks via `removeSymlink(expected)`; empty generated directories pruned bottom-up only when emptied by us; manifest deleted last. `--purge-analysis` deletes working data but not the profile; `--purge-profile` separately. Dry-run prints the same without changes.

- [ ] **Step 4: Run tests**

Run: `node --test test/remove.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(remove): safe removal with user-change preservation"
```

### Task 17: Evaluation harness

**Files:**
- Create: `src/evals/index.ts`, `src/evals/check.ts`, `src/evals/record.ts`, `src/evals/trigger-score.ts`, `test/evals.test.ts`
- Modify: `src/cli.ts` (`eval`)

**Interfaces:**
- Produces: `checkEvals(root): Promise<Diagnostic[]>` (schema, ids, unique case ids, referenced skills exist, retrieval expectations point to real files, trigger descriptions score above threshold); `recordResults(root, file): Promise<{accepted:string[]; rejected:string[]}>`; `scoreTrigger(description, prompt): number` (token overlap over stopwords, 0..1, threshold 0.25).

- [ ] **Step 1: Write the failing tests**

```ts
test('missing pressure case for verification is reported', async () => {
  const root = await readyInstalled();
  const file = `${root}/docs/agents/evals/verification.yaml`;
  writeFileSync(file, readFileSync(file, 'utf8').replace(/  - \{ id: pressure-1[\s\S]*?\n/, ''));
  assert.ok((await checkEvals(root)).some((d) => d.id === 'eval-missing-pressure'));
});
test('a recorded behavioral result is stored and validates', async () => {
  const root = await readyInstalled();
  const file = await writeResultFixture(root, { skill: 'verification', caseId: 'application-1', outcome: 'pass', evidence: 'tests/x' });
  const r = await recordResults(root, file);
  assert.deepEqual(r.accepted, ['verification/application-1']);
  assert.ok(existsSync(`${root}/.agent-setup/evals/results/verification.json`));
});
test('results for unknown skills or cases are rejected', async () => {
  const root = await readyInstalled();
  const file = await writeResultFixture(root, { skill: 'nope', caseId: 'application-1', outcome: 'pass', evidence: 'x' });
  const r = await recordResults(root, file);
  assert.deepEqual(r.accepted, []);
  assert.ok(r.rejected.length === 1);
});
test('a pass without evidence is rejected', async () => {
  const root = await readyInstalled();
  const file = await writeResultFixture(root, { skill: 'verification', caseId: 'application-1', outcome: 'pass', evidence: '' });
  assert.deepEqual((await recordResults(root, file)).accepted, []);
});
test('keyword-stuffed descriptions score low', () => {
  assert.ok(scoreTrigger('Use when anything at all happens in any project', 'fix login redirect loop') < 0.25);
  assert.ok(scoreTrigger('Use when login redirects loop or auth session is stale in apps/web', 'fix login redirect loop') >= 0.25);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `node --test test/evals.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

`checkEvals` validates the spec §9.2 case shape and the deterministic parts; `recordResults` merges into per-skill JSON, refuses a pass without `evidence`, and never deletes earlier results. `eval` writes the run brief to `.agent-setup/evals/brief.md` telling the client agent how to run application/pressure cases and what to record.

- [ ] **Step 4: Run tests**

Run: `node --test test/evals.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src test && git commit -m "feat(evals): deterministic checks and result recording"
```

### Task 18: Examples and screenshot-free transcripts

**Files:**
- Create: `examples/nextjs-web/`, `examples/expo-mobile/`, `examples/fastapi-backend/`, `examples/homarr-reference/README.md`, `scripts/examples.mjs`, `test/examples.test.ts`
- Modify: `src/cli.ts` (no new command; examples use the CLI)

**Interfaces:**
- Consumes: the real CLI through `main`, fixture builders from Task 7.
- Produces: `examples/<name>/{repo/ (input), discovery/, analysis/, design/, plan/, generated/, doctor.txt, update-test/, remove-test/}`; `scripts/examples.mjs` regenerates all three in temp dirs and fails on drift.

- [ ] **Step 1: Write the failing test** `test/examples.test.ts`

```ts
for (const name of ['nextjs-web', 'expo-mobile', 'fastapi-backend']) {
  test(`${name} reproduces its committed output`, async () => {
    const out = await regenerateExample(name);
    assert.equal(out, readFileSync(`examples/${name}/doctor.txt`, 'utf8'));
    assert.equal(await diffTree(outDir, `examples/${name}/generated`), []);
  });
}
test('homarr reference copies no Homarr-specific content', () => {
  const text = readFileSync('examples/homarr-reference/README.md', 'utf8');
  assert.doesNotMatch(text, /Mantine|@homarr|tRPC/);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `node --test test/examples.test.ts`
Expected: FAIL.

- [ ] **Step 3: Build the three example repositories and transcripts**

Each `repo/` is a minimal but real project (Next.js App Router with pnpm + Playwright, Expo Router with an authed API client and offline cache, FastAPI + SQLAlchemy + Alembic + pytest). Run discovery via the fallback path with a recorded answer script, then `analyze`, `plan`, `install`, `doctor`, a second install (empty diff), a user edit + `update --dry-run` conflict report, and `remove` (tree equals the original). Store the exact stdout/stderr in the transcript folders, the committed profile under `discovery/`, and the generated tree under `generated/`. `examples.mjs` is the single producer; the test just compares.

- [ ] **Step 4: Run the test**

Run: `node --test test/examples.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add examples scripts test && git commit -m "test(examples): three worked examples plus Homarr pattern reference"
```

### Task 19: Documentation, packaging, self-install

**Files:**
- Create: `README.md`, `docs/README.md`, `docs/profiles.md`, `docs/templates.md`, `docs/troubleshooting.md`, `.github/workflows/ci.yml`, `scripts/pack-test.mjs`
- Modify: `package.json` (files/scripts), `.agent-setup/*` if the self-run changes answers

**Interfaces:**
- Consumes: the built CLI.
- Produces: a publishable package and a CI pipeline that runs `npm test`, `npx tsc --noEmit`, `npm run build`, `npm pack`, and `node scripts/validate-agent-setup.mjs` on this repository.

- [ ] **Step 1: Write the failing test** `test/packaging.test.ts`

```ts
test('packed tarball has the bin, templates, profiles, and no postinstall', async () => {
  const files = await packList();
  for (const need of ['package/dist/bin.js','package/profiles/web.yaml','package/templates/validate-agent-setup.mjs','package/README.md','package/LICENSE'])
    assert.ok(files.includes(need), need);
  const pkg = JSON.parse(await readTarball('package/package.json'));
  assert.equal(pkg.scripts.postinstall, undefined);
  assert.match(pkg.engines.node, />=22/);
});
test('this repository passes its own doctor', async () => {
  const ds = await diagnose('.', {});
  assert.deepEqual(ds.filter((d) => d.severity === 'error'), []);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `node --test test/packaging.test.ts`
Expected: FAIL (not packed / no self setup).

- [ ] **Step 3: Write docs, CI, and run self-install**

README: 5-minute path (`npx repo-agent-setup install .`), CI path, update/remove, what is written where, security statement, client matrix, troubleshooting link. `docs/profiles.md` explains adding a profile; `docs/templates.md` the template contract; `docs/troubleshooting.md` the doctor ids and repairs. CI: Node 22/24 matrix. Then run `node src/bin.ts discover .`, answer remaining meta questions, `install . --profile library --client opencode --yes`, and commit the generated setup (this is work order step 1 made real). Fix generator output until `doctor` is clean and `AGENTS.md` reads well.

- [ ] **Step 4: Run the whole suite and the pack test**

Run: `npm test && npx tsc --noEmit && npm run build && node --test test/packaging.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "docs: usage, profiles, templates, troubleshooting; CI and self-install"
```

### Task 20: Final verification and independent review

**Files:**
- Modify: whatever the review finds; `docs/superpowers/plans/2026-11-28-repo-agent-setup.md` (tick steps)

**Interfaces:**
- Consumes: everything.

- [ ] **Step 1: Run the full gate fresh**

Run: `rm -rf dist && npm test && npx tsc --noEmit && npm run build && node scripts/validate-agent-setup.mjs && node scripts/examples.mjs --check`
Expected: all pass, examples no drift, doctor clean.

- [ ] **Step 2: Manual smoke on a throwaway repository**

Run in a temp dir: `node <repo>/dist/bin.js install . --profile minimal --client opencode --yes`, then `doctor .`, `update . --dry-run`, `remove . --yes`, and confirm `git status` is empty afterwards. Record the transcript in the commit message.

- [ ] **Step 3: Independent review**

Dispatch a fresh reviewer subagent with the spec and the branch diff; ask for findings by severity with file:line, focusing on the Review Focus list and the spec's security/idempotency sections. Triage every finding; fix real ones with a failing test first.

- [ ] **Step 4: Re-run the gate and commit**

Run the same commands as Step 1 plus `node --test test/examples.test.ts`.
Expected: PASS.

```bash
git add -A && git commit -m "fix: address final review findings"
```

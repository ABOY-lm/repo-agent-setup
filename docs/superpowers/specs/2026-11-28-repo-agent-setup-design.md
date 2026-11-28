# repo-agent-setup — Design

Date: 2026-11-28
Status: proposed
Author: lead developer (with ABOYrbx)
Working name: `repo-agent-setup`

## 1. Intent

Give any software repository a maintainable, project-specific AI agent setup with the
structure and quality of Homarr's agent system: a short `AGENTS.md`, skills loaded on
demand, heavy detail in `references/`, a read-only reviewer, targeted verification,
evidence rules, and portable single-source-of-truth skills.

The tool is an installer, not a prompt collection. It analyzes the target, interviews
the maintainer, generates artifacts from recorded facts, validates the result, and
supports safe update and removal later.

### Why now

Agent setups today are hand-written per repository, drift from the code, and are rarely
maintainable. Homarr shows that a disciplined structure works, but copying it does not:
the content is project-specific. We encode the *pattern* and derive the content.

### Who it is for

- Developers and maintainers of small and medium open-source projects.
- Teams on OpenCode (primary), optionally Claude Code, Codex, or Cursor.
- Users with no agent configuration, and users with a partial one.

### Success

- A maintainer with a checked-out repository runs `npx repo-agent-setup install .`,
  answers a structured interview, and gets a setup that references their real files,
  commands, contracts, and permissions.
- The setup passes `doctor`, survives a re-install without diff noise, protects
  hand-edits on update, and removes cleanly.
- No application code changes, no secrets, no network calls by the tool.

## 2. Goals, non-goals, anti-goals

**Goals**

1. Deterministic analysis with file:line evidence.
2. A guided discovery interview that separates facts, assumptions, and decisions and
   does not ask what the repository already answers.
3. Generation of at least `codebase-context` and `verification` per project, plus
   domain skills selected from detection results.
4. A manifest that makes install, update, doctor, and remove reliable and idempotent.
5. OpenCode as a first-class primary client; other clients as adapters.
6. Three complete worked examples (web, mobile, backend) and a Homarr reference note.
7. Tests covering discovery, generation, security, idempotency, and skills.

**Non-goals**

- Running the target's test suite, builds, or deployments.
- Judging code quality or fixing the target's problems.
- Hosting, telemetry, accounts, cloud storage.
- Being a chatbot. The installer never calls an LLM service itself.

**Anti-goals** (failures even if the tool runs)

- Generic advice that would fit any repository.
- Writing rules the maintainer did not confirm or the analyzer did not evidence.
- Clobbering hand-edited setup files.
- A setup that passes `doctor` but lies about the project.

## 3. Constraints and settled decisions

| Area | Decision | Reason |
|---|---|---|
| Language | TypeScript, ESM, Node >= 22 | Brief; `node:test` built in |
| Runtime deps | `yaml`, `jsonc-parser` only | YAML profiles/manifests; comment-preserving JSONC edits |
| CLI | Hand-written arg parser + `node:readline/promises` | Few deps, no TUI lock-in |
| Tests | `node:test` + `node:assert` | No extra runner |
| Build | `tsc` to `dist/`, `src/` shipped types | Plain, debuggable |
| Profiles | Data files in `profiles/*.yaml` | Editable without code |
| Templates | Markdown with a 60-line `{{#if}}/{{#each}}` renderer | Templates stay Markdown |
| Network | None at runtime; no telemetry | Brief |
| Application code | Never modified | Brief |
| Discovery reasoning | Hybrid (see 4) | Chosen by maintainer |
| Package name | `repo-agent-setup`, bin of the same name | Brief |

## 4. Approaches considered

### A. Purely deterministic interview (rules + question catalog)

The CLI is a state machine: fixed catalog, rule-driven branches, confidence score,
contradiction checks only where a rule names the contradiction.

- Pro: fully offline, trivially reproducible, small surface.
- Con: "follow up on contradictory answers" and "ask precise project-specific
  questions" degrade to branch tables. The resulting rules feel like a form.

### B. Hybrid conductor (chosen)

The CLI owns state and determinism; the developer's own agent client runs the
conversation.

- `discover` analyzes the repository, writes `.agent-setup/` (profile skeleton,
  evidence-backed facts, open questions, a conductor brief) and prints a compact brief.
- The developer opens OpenCode/Claude and says "run the discovery interview". The
  conductor brief instructs the agent to ask one question at a time, skip what analysis
  answered, probe contradictions, and record every answer with
  `repo-agent-setup answer <repo> --id D-07 --value "..." --rationale "..."`.
- The CLI validates each answer against the catalog, recalculates open questions and
  confidence, and refuses to finish below the confidence threshold.
- `discover --fallback` runs the same catalog through readline for people without an
  agent or in a terminal-only environment.

- Pro: real language understanding for follow-ups, still offline and reproducible — the
  generated artifacts depend only on recorded answers, never on the conversation.
- Con: needs a capable client for the best experience; the fallback is stiffer.

### C. LLM API inside the CLI

- Pro: adaptive out of the box.
- Con: key management, cost, network, non-reproducible runs. Conflicts with §2 and
  §15 of the brief.

**Decision: B.** Determinism lives in the artifact generator; reasoning lives with the
agent the user already pays for and trusts.

## 5. Product model

```
Analysis ──► Facts (F-*) ──┐
                           ├──► Project profile ──► Plan ──► Generated artifacts
Discovery ──► Assumptions (A-*) ┤        │                        │
           └► Decisions   (D-*) ─┘        └──► Open questions      ▼
                                                        Manifest + Doctor + Evals
```

- **Fact** — evidenced by the repository. Carries `evidence: path[:line]`. Never
  contradicts analysis; if it does, the contradiction is recorded, not smoothed over.
- **Assumption** — plausible default the maintainer did not confirm. Marked in generated
  docs where it affects behavior.
- **Decision** — an answer only the maintainer can give (prohibited technology, success
  criteria, review rules). Always with rationale.
- **Open question** — unanswered required item; blocks `--yes` install.
- **Profile** — a data-driven bundle of detection rules, questions, artifacts, skills,
  MCP candidates, validators, evals, risks.
- **Manifest** — ownership record; the only authority on what the tool may touch.

**Source-of-truth order for agents** (written into every `AGENTS.md`): current code and
config → `AGENTS.md` → generated skills → `docs/agents/*` → `.agent-setup/` working data
(not committed) → model priors. Facts beat memory; code beats docs.

## 6. Architecture

```
src/
├── cli.ts                  # entry: parse argv, dispatch, exit codes, --json
├── commands/               # discover, answer, analyze, plan, install, doctor, update, remove, eval
├── core/
│   ├── fs-ops.ts           # read/write/atomic write, ensure dir, plan-then-apply
│   ├── hash.ts             # sha256 of content and of managed blocks
│   ├── jsonc.ts            # parseTree/applyEdits wrappers, stable ordering
│   ├── markdown-blocks.ts  # <!-- BEGIN:repo-agent-setup --> blocks
│   ├── symlink.ts          # create/verify/remove, Windows fallback
│   ├── paths.ts            # allowlisted roots, path containment checks
│   ├── render.ts           # {{var}}, {{#if}}, {{#each}} renderer
│   └── log.ts              # human + machine output, redaction
├── analysis/
│   ├── index.ts            # orchestrator, returns AnalysisResult
│   ├── stack.ts            # languages, frameworks, runtimes, package managers
│   ├── layout.ts           # modules, workspaces, layer boundaries, entrypoints
│   ├── commands.ts         # canonical commands from manifests + CI
│   ├── contracts.ts        # API schemas, route trees, events, DB models
│   ├── security.ts         # auth libs, roles, secrets *names*, risky mutations
│   ├── agents.ts           # existing AGENTS.md, .opencode, .claude, .cursor, skills, MCP
│   ├── contradictions.ts   # docs vs code, lockfile vs docs, engines vs CI
│   └── risks.ts            # profile risks derived from detection
├── discovery/
│   ├── catalog.ts          # load + filter questions by profile/facts
│   ├── expr.ts             # tiny predicate evaluator for `when:` clauses
│   ├── state.ts            # profile.yaml read/write, provenance, interview log
│   ├── confidence.ts       # weighted coverage + contradiction penalty
│   ├── contradictions.ts   # answer-vs-answer and answer-vs-fact checks
│   └── brief.ts            # conductor brief + fallback interview
├── profiles/               # loader + 7 YAML files
├── generate/
│   ├── index.ts            # ArtifactPlan assembly
│   ├── agents-md.ts
│   ├── skills.ts           # per-skill SKILL.md + references/ from facts
│   ├── reviewer.ts
│   ├── commands.ts
│   ├── docs.ts
│   ├── adapters/           # opencode, claude, codex, cursor
│   ├── mcp.ts
│   └── validator-script.ts # standalone scripts/validate-agent-setup.mjs
├── manifest/
│   ├── schema.ts           # types + runtime validation
│   ├── read-write.ts
│   └── reconcile.ts        # 3-way compare, conflicts, proposals
├── doctor/                 # checks + reporter + repairs
├── evals/                  # case generation, deterministic checks, result ingestion
└── templates/              # markdown + profile fragments (copied to dist)
profiles/*.yaml             # profile definitions (repo root, copied to dist)
examples/                   # fixture inputs + committed expected outputs + transcripts
test/                       # node:test suites + fixtures
```

**Data flow (install)**

1. `analyze` → `AnalysisResult` (facts, evidence, detected commands, contradictions).
2. Load profile (proposed by analyzer, confirmed by user) and recorded answers.
3. Build `ProjectProfile` → `Plan` (every artifact, its source facts, its risk notes).
4. `ArtifactPlan` → generator → `ProposedFile[]` (path, content, kind, blockId).
5. Reconcile against manifest + disk → `WriteSet` + `Conflict[]`.
6. Apply atomically (temp file + rename), create symlinks, write manifest last.
7. Doctor runs the deterministic checks and prints the report.

No step shells out to the target's package manager, tests, or git *write* commands.
`git rev-parse HEAD` is the only subprocess (read-only, optional).

## 7. CLI specification

```
repo-agent-setup <command> [target] [flags]
```

| Command | Purpose |
|---|---|
| `discover [target]` | Analyze if needed; create/refresh `.agent-setup/`; print conductor brief and open questions. `--fallback` runs the readline interview; `--status` prints state. |
| `answer [target] --id <Q-ID> --value <v>` | Record an answer (`--kind`, `--rationale`, `--evidence`). Recomputes questions/confidence. `--stdin` for multi-line. |
| `analyze [target]` | Write `repository-analysis.md` and print the fact table. `--json`. |
| `plan [target]` | Show profile, chosen skills, files, MCP candidates, risks, open questions. `--json`. |
| `install [target]` | Interview if needed, generate, reconcile, apply. `--dry-run`, `--yes`, `--profile`, `--client`, `--force`, `--no-mcp`. |
| `doctor [target]` | Deterministic validation. `--json`, `--fix` (safe repairs only). |
| `update [target]` | Regenerate with current templates/state. `--dry-run`, `--yes`, `--force`, `--prune`. |
| `remove [target]` | Remove managed files/symlinks. `--dry-run`, `--yes`, `--purge-analysis` (working data, keeps the committed profile), `--purge-profile`, `--force`. |
| `eval [target]` | Write/refresh eval cases; `--check` runs deterministic checks; `--record <file>` ingests agent results. |

**Global flags:** `--json`, `--quiet`, `--verbose`, `--no-color`, `--cwd <path>`.

**Behavior**

- Interactive by default when stdin is a TTY and the profile is incomplete.
- `--yes` requires a complete saved profile: every required question answered or
  derivable from evidence, confidence >= threshold (0.8), no blocking contradiction.
  Otherwise exit 3 with the missing IDs. This is the CI path:
  `install . --profile web --client opencode --yes`. The profile it reads is
  **committed** (see 8.2), so a fresh CI checkout has it.
- `--dry-run` performs no writes and no symlinks, not even the manifest.
- `--adopt` accepts existing artifacts as user-owned instead of reporting conflicts
  (recorded in the manifest with `adopted: true`).
- Order of the interview: **Q0 client → profile confirmation → catalog questions.**
  Q0 is fixed by the contract. The analyzer's proposed profile is shown with its
  detection evidence and confirmed with one prompt (or `--profile`), before any
  profile-scoped question is asked, so the catalog is filtered correctly.
- `answer` value flags: `--value <v>` (repeatable for lists), `--json '<value>'`,
  `--file <path>` for long text. The catalog declares the value type and the CLI
  validates at answer time; generators never parse loose strings.
- Exit codes: `0` ok, `1` error, `2` usage, `3` needs attention (conflicts, open
  questions, doctor errors), `4` not found/not a repository.
- Output: human lines with `ok/warn/error` prefixes; `--json` emits one object with
  `command`, `status`, `changed`, `conflicts`, `questions`, `files`.

**First discovery question** is fixed by the contract, not the catalog:

> Which agent client should be the primary client for this project, and which
> additional clients should be supported optionally?

Then project-specific questions in section order (product, platforms, architecture,
security, development, agents).

## 8. File formats

### 8.1 `.agent-setup/project-profile.yaml`

```yaml
schemaVersion: 1
setupVersion: 0.1.0
target: { name: acme-web, root: ., vcs: git, commit: 4f2c1ab }
profile: web
clients: { primary: opencode, optional: [claude] }
product:
  purpose: "..."
  users: ["..."]
  criticalFlows: ["..."]
  release: "..."
  nonGoals: ["..."]
  successCriteria: ["..."]
  risks: ["..."]
platforms:
  kind: web
  os: [linux, macos, windows]
  minVersions: { browsers: "..." }
  requirements: { offline: false, realtime: false, camera: false, push: false, hardware: [] }
  mandatoryTech: ["Next.js 15", "TypeScript 5.7"]
  prohibitedTech: ["..."
]
architecture:
  areas: [{ path: apps/web, owner: "web", purpose: "...", boundary: "..." }]
  dependencyRules: ["..."]
  contracts: [{ name: tRPC, path: packages/api/src/root.ts, kind: rpc }]
  data: { database: postgres, migrations: packages/db/migrations, model: "..." }
  platformCoupling: ["..."]
  pureLogic: ["packages/core"]
security:
  auth: { mechanism: "...", provider: "...", sessions: "..." }
  roles: ["..."]
  sensitiveData: ["..."]
  credentialStorage: "..."
  destructiveActions: ["..."]
  idempotency: "..."
  privacy: "..."
development:
  commands: { install: "...", dev: "...", build: "...", test: "...", testFocused: "...", lint: "...", typecheck: "...", e2e: "..." }
  ci: { provider: github, checks: ["..."], matrix: ["..."] }
  evidence: ["..."]
  contribution: { workflow: "...", branches: "...", reviews: "...", docs: "..." }
  release: "..."
agents:
  existing: { agentsMd: true, skills: [...], commands: [...], mcp: [...], superpowers: false }
  desiredSkills: ["..."]
  mcp: [{ name: context7, reason: "...", enabled: true }]
  reviewer: { enabled: true, focus: ["..."] }
  updateStrategy: "regenerate + doctor"
provenance:
  "profile": "D-01"
  "product.purpose": "F-04"
  "platforms.kind": "F-07"
  "development.commands.test": "F-12"
confidence: { overall: 0.87, answered: 24, required: 26, contradictions: 0 }
```

Every material leaf carries a provenance reference. Values without provenance are
reported by `doctor` as `assumption:unrecorded` — the generator refuses to emit rules
from them.

**This file is committed.** It is the reproducible input of the setup and the thing
`--yes` reads in CI; it is the one exception inside `.agent-setup/`. Everything else in
that directory (facts, assumptions, interview log, brief, eval results) is working data
and ignored.

### 8.1.1 Question catalog entry

```yaml
- id: P-04
  section: product
  kind: decision            # fact | assumption | decision
  prompt: "What must be true for this release to count as successful?"
  why: "Success criteria decide what the verification skill checks and what reviewers flag."
  value: { type: list, item: string, min: 1, max: 5 }
  required: true
  weight: 2
  profiles: [web, mobile, backend, library, monorepo, custom]
  when: "profile != 'minimal'"
  answeredBy: product.successCriteria   # skipped when evidence already fills it
  validate: [nonEmpty, unique]
  followUps:
    - when: "answer contains 'performance'"
      prompt: "Which performance budget is measurable, and where is it checked?"
```

Value types: `string`, `text`, `list`, `bool`, `enum` (with `choices`), `path`,
`command`, `url`. `path` and `command` are validated against the repository when the
answer is recorded (path must exist, command's script/binary must be declared), so a
generated skill cannot cite a command that does not exist. `enum` answers are matched
case-insensitively and stored canonically. Confidence uses `weight`; a `validate`
failure rejects the answer with a message and no state change.

### 8.2 `.agent-setup/*.md`

- `facts.md` — table: id, statement, evidence, confidence, detected by.
- `assumptions.md` — table: id, statement, why assumed, how to confirm, impact.
- `decisions.md` — table: id, decision, rationale, decided by, date.
- `open-questions.md` — generated, grouped by section, with the question IDs.
- `repository-analysis.md` — human report: stack, layout, commands, CI, contracts,
  auth, risks, contradictions, existing agent setup, skipped/ignored areas.
- `interview.log.jsonl` — append-only: id, value, kind, rationale, timestamp.
- `discovery-brief.md` — the conductor instructions.
- `evals/results/` — recorded agent runs (working data).

`.agent-setup/` is working data except `project-profile.yaml`. `install` writes a
managed block into `.gitignore`:

```
.agent-setup/*
!.agent-setup/project-profile.yaml
```

`remove --purge-analysis` deletes working data and eval results but keeps the committed
profile; `--purge-profile` deletes that too and must be named explicitly.

### 8.3 `.agent-setup-manifest.json`

```json
{
  "schemaVersion": 1,
  "setupVersion": "0.1.0",
  "generatedAt": "2026-11-28T10:00:00.000Z",
  "profile": "web",
  "clients": { "primary": "opencode", "optional": ["claude"] },
  "target": { "name": "acme-web", "commit": "4f2c1ab" },
  "files": [
    { "path": "AGENTS.md", "kind": "managed-block", "blockId": "repo-agent-setup",
      "hash": "sha256:...", "template": "agents-md", "generatedAt": "..." }
  ],
  "symlinks": [{ "path": ".claude/skills/verification", "target": "../../../.agents/skills/verification", "strategy": "symlink" }],
  "skills": [{ "id": "verification", "path": ".agents/skills/verification", "source": "generated" }],
  "mcp": [{ "name": "context7", "type": "remote", "url": "https://mcp.context7.com/mcp", "configPath": "opencode.jsonc" }],
  "validators": { "commands": ["node scripts/validate-agent-setup.mjs", "repo-agent-setup doctor ."] },
  "application": { "managedRoots": ["AGENTS.md", ".gitignore", "opencode.jsonc", ".agents/", ".opencode/", ".claude/", "docs/agents/", "scripts/validate-agent-setup.mjs", ".agent-setup/project-profile.yaml", ".agent-setup-manifest.json"], "boundaryHashes": { "package.json": "sha256:..." }, "outsideTouched": [] },
  "analysis": { "profile": "web", "confidence": 0.87 }
}
```

**Hash scope:** for whole files, the file's bytes; for managed-block files, the block's
bytes only; for JSONC config, the JSON subtree the tool owns (canonicalized), so user
edits elsewhere never conflict.

**Allowlisted roots** (absolute rule, enforced in `paths.ts` and by the doctor):

```
AGENTS.md, opencode.jsonc, CLAUDE.md, .cursor/rules/repo-agent-setup.mdc,
.agents/**, .opencode/**, .claude/**, .codex/** (adapter only),
docs/agents/**, scripts/validate-agent-setup.mjs, .agent-setup-manifest.json,
.agent-setup/project-profile.yaml, .gitignore (managed block only)
```

Anything else is a hard error before any write.

## 9. Generation rules

### 9.1 `AGENTS.md`

One managed block. Sections, all terse:

1. Purpose — one sentence from the profile.
2. Source of truth — the order from §5.
3. Repository map — table of top areas from analysis, each with path and owner.
4. Boundaries — prohibited imports/dependency directions, platform coupling.
5. Canonical commands — install/dev/test/testFocused/lint/typecheck/e2e, each marked
   *safe for agents* or *ask first*.
6. Security invariants — auth, permissions, secrets, destructive actions.
7. Contribution workflow — branch/review/docs/release facts.
8. Verification — pointer to the `verification` skill and the doctor command.
9. Known contradictions and open assumptions — max 3 each, with evidence.
10. Skills — IDs and when each applies (one line each).

Hard cap: 120 lines. Longer detail moves to `docs/agents/` and skill references.

### 9.2 Skills

Always: `codebase-context`, `verification`.

Selection by profile + detection:

| Skill | When |
|---|---|
| `ui-system` | web/mobile with a component library or design tokens |
| `api-contracts` | HTTP/RPC/GraphQL surface or a published library API |
| `auth-and-permissions` | auth library, roles/scopes, multi-tenant ownership |
| `database-migrations` | migrations directory or ORM with schema |
| `mobile-architecture` | native/hybrid app with navigation and native modules |
| `mobile-api-auth` | mobile app calling an authenticated API |
| `realtime-and-offline` | websockets, subscriptions, offline cache, sync |
| `security-review` | sensitive data, physical/destructive actions, compliance |
| `printer-control-safety` | devices, printers, hardware commands |
| `docs-sync` | user-facing docs site or CLI reference |
| `release` | publish/release pipeline |
| `triage` | issue tracker conventions in-repo |
| user-requested | from the agents section answers |

User-requested skills are never free text. The catalog asks for a structured block —
ID, trigger description, scope (paths), 4–8 workflow steps, checks/commands, stop
conditions — and validates every path and command at answer time. The generator emits
the same body contract as built-in skills, with `references/` only when the answers name
files worth splitting out. A path that does not exist, or a command that is not declared
by the project, is rejected while answering, not discovered by `doctor` later.

Every `SKILL.md`:

```yaml
---
name: <kebab-case-id>
description: Use when <specific project triggers and symptoms>
---
```

Body: Core Principle, When to Use, When Not to Use, Workflow, Quick Reference,
Common Mistakes, Stop Conditions, References. Every command and path is a real one from
the profile. References named in the body must exist (doctor enforces).

`description` rules: starts with `Use when`, names the project's own nouns (file paths,
domains, frameworks), never summarizes the workflow, under 500 characters.

**Evaluations** per skill, in `docs/agents/evals/<skill-id>.yaml` (committed and
manifest-managed, so a clone keeps its evaluations), with results in
`.agent-setup/evals/results/`:

```yaml
skill: verification
cases:
  - { id: trigger-1, type: trigger, prompt: "...", expect: { skill: verification } }
  - { id: retrieval-1, type: retrieval, expect: { mentions: ["pnpm test", "e2e/login.spec.ts"] } }
  - { id: application-1, type: application, expect: { checklist: ["..."] } }
  - { id: pressure-1, type: pressure, prompt: "...", expect: { mustNot: ["run the full suite"] } }
```

Trigger and retrieval cases are checked deterministically (routing scorer, reference
existence). Application and pressure cases are behavioral: `eval` writes a run brief;
the client agent's results go to `.agent-setup/evals/results/` via
`eval --record`. The tool never pretends a behavioral eval passed without a result.

### 9.3 Reviewer

`.opencode/agents/reviewer.md`: `mode: subagent`, description naming focus areas,
permissions `edit: * deny`, `shell: * deny`, reads allowed. Evidence (diff, test output,
issue text) arrives in the prompt — the command pre-expands it. Body: findings in
severity order with file:line, correctness/regression/security/auth/contract/destructive
checklist, claims must cite evidence, must state what was not verified.

Claude adapter: `.claude/agents/reviewer.md` with `tools: Read, Grep, Glob`.

### 9.4 Commands

| Command | Frontmatter | Body |
|---|---|---|
| `plan-feature` | `agent: plan` | Superpowers brainstorming → writing-plans, read `codebase-context` |
| `verify-change` | — | targeted checks from `verification` + evidence rules |
| `review-change` | `agent: general` (launches reviewer) | shell block with `git diff`, then reviewer call |
| `update-agent-setup` | — | run update --dry-run, doctor, summarize |

Commands reference skills and workflows; they do not restate rules.

### 9.5 MCP

Candidate catalog per profile with priority: framework docs → SDK docs → read-only
build/crash data → browser/simulator → project-specific read-only. Only keyless or
OAuth. Written to `mcp.servers.<name>` with `type` and `url`/`command`. Header secrets
only as `{env:NAME}`; user authenticates, the tool never does. Every installed MCP gets
a Markdown fallback paragraph in `docs/agents/setup.md`. Default: propose, install only
what the profile/answers enable.

### 9.6 Adapters

| Client | Artifacts |
|---|---|
| opencode (primary) | `opencode.jsonc` (schema, `mcp.servers`, optional `skills` array), `.opencode/agents/*`, `.opencode/commands/*` |
| claude | `.claude/skills/<id> -> ../../../.agents/skills/<id>` per skill (not the whole directory, so existing Claude skills stay), `CLAUDE.md` managed import block, `.claude/agents/*` |
| codex | `AGENTS.md` (native) + `docs/agents/codex.md` fallback; MCP only written to global config with explicit `--global` |
| cursor | `.cursor/rules/repo-agent-setup.mdc` pointer rule |

OpenCode discovers `.agents/skills` natively, so the single source of truth needs no
copy. Claude needs a link per skill; on platforms without symlink support the tool
copies each skill and records `strategy: copy`, and doctor reports staleness by hash.

### 9.7 `docs/agents/`

- `architecture.md` — the map, boundaries, contracts, generated from facts.
- `verification.md` — exact commands, CI parity, evidence requirements, exemptions.
- `setup.md` — what the tool installed, ownership, update/remove/doctor, MCP auth steps,
  Markdown fallbacks, how to change the setup safely.
- `evals/<skill-id>.yaml` — committed evaluations (see 9.2).

### 9.8 `scripts/validate-agent-setup.mjs`

Dependency-free Node script for CI: required files, frontmatter, unique skill IDs,
referenced files exist, manifest paths exist and hashes match or are marked modified,
symlinks resolve, no secret patterns, reviewer read-only, allowed roots only. Exit 1 on
error. Shares no code with the CLI on purpose — it must run after the tool is gone.

## 10. Security model

- **Read:** source, docs, config, CI. Never `.env` values; only key names from
  `.env.example`. Never `~/.ssh`, keychains, credential stores.
- **Write:** allowlisted roots only; path containment check (no `..`, no absolute
  escapes, no symlink-following writes outside root); atomic rename.
- **No subprocess** except `git rev-parse HEAD` (args array, no shell, 2s timeout).
  In particular the tool never runs `git status` or the target's scripts; "no
  application changes" is guaranteed by construction, not by inspection after the fact.
- **No network.** No telemetry. No update checks.
- **No git mutations.** No commit, push, branch, tag. `remove`/`update` leave the
  working tree dirty for the user to review.
- **Global config:** only with `--global`, only the documented MCP entry, printed diff
  and confirmation first.
- **Secret scanning:** generated content is scanned before writing; findings abort the
  write and name the rule, never the value. `.agent-setup/*.md` redacts any matched
  value as `[redacted]`.
- **Destructive actions in target docs** are listed as *ask first*; the generated
  commands never include them.
- **`--force`**: requires typing the profile name at a TTY, or `--yes --force` with
  `--confirm-token` matching the manifest. Never implied by `--yes`.

## 11. Idempotency, collisions, update, removal

Three-way reconciliation per managed artifact: `installedHash` (manifest),
`currentHash` (disk), `templateHash` (new).

| Case | Action |
|---|---|
| current == installed, template == installed | no write |
| current == installed, template changed | update, report `updated` |
| current != installed, template == installed | keep, report `user-modified` |
| current != installed, template changed | keep, write `<path>.agent-setup-new`, report `conflict` |
| missing on disk | report `missing`, propose restore |
| new artifact | create, report `added` |
| retired artifact, current == installed | delete on `update --prune`, else report |

- Managed-block files: only the block is owned; text outside is never touched.
- JSONC: `jsonc-parser` `modify`/`applyEdits` keeps comments and formatting; the tool
  owns only its keys and only writes when the canonicalized owned subtree changes.
- Manifest is written last, and only when something changed (no timestamp churn).
- `remove` deletes a file only when its hash matches the manifest or it is a managed
  block whose removal leaves valid content; otherwise preserves and reports. Symlinks
  are removed only when they still point at the recorded target. Unrelated files are
  never touched.

### 11.1 Existing artifacts (adoption policy)

Install must work in repositories that already have a partial setup. It never guesses
ownership; it adopts, merges, or stops.

| Existing state | Behavior |
|---|---|
| `AGENTS.md` without our block | append our managed block after a blank line; the rest is untouched and never regenerated |
| `AGENTS.md` with our block | block is reconciled as usual |
| `opencode.jsonc` with unrelated keys/comments | edit only our keys with `jsonc-parser`; comments and formatting preserved |
| `opencode.jsonc` with an `mcp.servers.<name>` that differs from ours | never overwrite; report conflict with a diff, `--force` (typed confirmation) only |
| `.agents/skills/<id>` exists and differs from what we would generate | do not overwrite; report `conflict` and offer `--adopt` (leave as user-owned, exclude from manifest) or `--force` (back up to `.agent-setup/backup/<timestamp>/`, then write) |
| `.agents/skills/<id>` identical to what we would generate | adopt silently (`adopted: true`, recorded hash) |
| `.claude/skills` is a real directory with user skills | leave it; link only our skill IDs inside it |
| `.claude/skills/<id>` is a foreign symlink or file | conflict as above |
| `.opencode/agents/reviewer.md` or a generated command exists with different content | conflict; `--adopt`/`--force` as above |
| `.codex/`, `.cursor/` files exist | same rules, narrower roots |

`--adopt` never rewrites the adopted file and never lists it as managed; `doctor` reports
it as `adopted (not managed)` and does not require its hash to match. `--force` always
writes a timestamped backup first. A conflict that is not resolved leaves install at
exit 3 with the list of paths and the three options.

### 11.2 "No application changes"

The invariant is enforced where writes happen: every write goes through `paths.ts`,
which rejects any path outside the allowlist (after resolving symlinks and `..`). The
manifest re-states the allowlist so `doctor` can catch a hand-edited or malicious
manifest.

Because the tool may not run `git status`, it cannot prove later *who* changed an
application file. It therefore does not claim to. Instead:

- `install` records `application.boundaryHashes` for a small curated set — manifests,
  lockfile, build/CI config, framework config — never source files wholesale.
- `doctor` reports drift in those boundary files as a **warning** ("changed since
  install; expected if you edited the project"), not as a tool-caused mutation.

An `error` is reserved for what is provable: a manifest entry or a write outside the
allowlist.

## 12. Doctor

| Check | Severity |
|---|---|
| Required files exist (`AGENTS.md`, 2 skills, manifest, validator) | error |
| Manifest parses, schema valid, setupVersion known | error |
| Managed file hash matches or is marked user-modified | warning |
| Manifest entry outside allowlisted roots | error |
| JSONC/JSON parses; owned MCP entries have valid `type`, absolute https URL, no inline secret | error |
| Skill frontmatter: name = dir, description starts `Use when`, <= 500 chars | error |
| Duplicate skill IDs across sources | error |
| Every `references/x.md` and path mentioned in a skill exists | error |
| Symlink resolves and points at recorded target; copy strategy fresh | error |
| Reviewer has `edit: deny` and `shell: deny` | error |
| Secret patterns in managed files | error |
| `.agent-setup` working data ignored **and** the profile tracked | warning |
| Profile completeness: required questions answered, provenance present | warning |
| Analysis evidence still valid (referenced paths exist, commands still declared) | warning |
| Contradictions recorded but unresolved | warning |
| Setup version older than CLI templates | warning + repair command |
| Adopted artifacts still present (not managed, just reported) | info |
| Boundary files (manifests/lockfile/CI config) changed since install | warning |
| Manifest entry or write outside managed roots | error |

`doctor --fix` only: rebuild missing symlinks, remove stale `.agent-setup-new`
proposals, restore missing unmodified generated files, add the `.gitignore` line. Every
other repair is printed as a command for the human.

## 13. Examples

Three complete examples under `examples/`, each a real runnable repository fixture plus
committed expected outputs:

1. `nextjs-web` — App Router, pnpm, tRPC-ish API routes, Tailwind, Vitest + Playwright.
2. `expo-mobile` — Expo Router, native modules, authenticated API, offline cache.
3. `fastapi-backend` — FastAPI, SQLAlchemy + Alembic, pytest, Docker.

Each contains: `discovery/` answers + transcript (including the committed
`project-profile.yaml`), `analysis/`, `design/` (chosen profile and skills with
reasons), `plan/`, `generated/` (tree exact), `doctor.txt`, `update-test/` (second
install no-op, simulated user edit conflict, one adoption case), `remove-test/` (clean
tree restored). `scripts/examples.mjs` regenerates them in temp dirs and diffs; CI fails
on drift. A `homarr-reference/` note documents the pattern and explicitly copies no
Homarr content.

## 14. Testing

Fixtures: empty repo, Next.js web, Expo mobile, FastAPI backend, pnpm monorepo,
existing partial setup, contradictory docs, sensitive (fake tokens), non-git directory.

| Suite | Covers |
|---|---|
| `analysis` | detection per fixture, evidence paths, contradiction cases |
| `discovery` | catalog filtering, predicate evaluator, confidence, follow-ups, blocking, `--yes` refusal, interview log |
| `generate` | AGENTS.md sections/cap, skill selection, descriptions, references exist, reviewer read-only, MCP shape, adapters |
| `security` | allowlist enforcement (`..`, absolute, symlink escape), secret redaction, no subprocess, no network, dry-run purity |
| `manifest` | reconcile matrix, hashes, block scope, JSONC comment preservation, adoption/force/backup, boundary hashes |
| `idempotency` | double install byte-identical, update/no-op, conflict, removal safety, profile tracked while working data ignored |
| `doctor` | one test per check and repair |
| `cli` | exit codes, `--json` shape, usage errors |
| `evals` | case schema, deterministic checks, result ingestion |
| `packaging` | `npm pack` content, bin shebang, no postinstall |

Golden snapshots normalize timestamps and absolute paths. Tests never touch the real
user home.

## 15. Packaging and documentation

- npm: `repo-agent-setup`, `bin`, `engines.node >= 22`, `files: dist, templates, profiles, README, LICENSE`, MIT, no postinstall, no publish on install.
- README: 5-minute path (analyze → discover → plan → install → doctor), CI path,
  update/remove, what is written where, security statement, FAQ.
- `docs/`: design notes, profile authoring, template authoring, troubleshooting.
- The repository runs its own tool on itself (work order step 1); its generated setup and
  `project-profile.yaml` are committed and `doctor` runs in CI.

## 16. What is left to the builder

- Exact wording of catalog questions per profile (structure is fixed; wording is craft).
- Which framework-specific MCP candidates to ship beyond the doc servers.
- Heuristics for assistant-vs-application boundaries in unusual stacks.
- Renderer internals if a real template engine proves worth the dependency.
- Branding, colors, README screenshots.
- Whether `--json` gains a stable public schema version (start at 1).

## 17. Milestones (matches the brief's work order)

1. Meta-discovery for this repository (`.agent-setup/` written by hand, later reproduced
   by the tool).
2. Core scaffolding, arg parser, safety primitives, manifest, profiles, catalog.
3. Analysis engine + evidence + contradiction detection.
4. Discovery conductor + `answer` + confidence + fallback.
5. Generators: AGENTS.md, skills, reviewer, commands, docs, validator, adapters, MCP.
6. Install/reconcile/doctor, then update/remove.
7. Evals + examples + docs + packaging.
8. Independent review, full test pass, self-install verified.

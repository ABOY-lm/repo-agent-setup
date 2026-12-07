# repo-agent-setup

Install a maintainable, project-specific AI agent setup into any software repository.

Following the Homarr pattern, the tool analyzes a target repository, runs a guided
discovery interview, and generates a concise `AGENTS.md`, on-demand skills with
`references/`, a read-only reviewer, commands, documentation, a standalone validator
and a manifest. Analysis happens before generation, and facts, assumptions and decisions
stay separate. Only agent artifacts are written: no application code, no secrets, no
network, no commits, no deploys.

## Installation

Install the CLI globally with one command (Node.js 22.18+ required):

```sh
curl -fsSL https://github.com/ABOYrbx/repo-agent-setup/releases/latest/download/install.sh | sh
```

The script looks up the **latest GitHub release** automatically, downloads its source
tarball and runs `npm install -g` on it. Re-running the command updates to the newest
release — no README change needed when a new version ships.

To pin a specific version instead, set `VERSION` before the pipe:

```sh
curl -fsSL https://github.com/ABOYrbx/repo-agent-setup/releases/latest/download/install.sh | VERSION=v0.1.0 sh
```

You can also install a release directly without the script:

```sh
npm install -g https://codeload.github.com/ABOYrbx/repo-agent-setup/tar.gz/refs/tags/v0.1.0
```

## Five-minute path

```sh
npx repo-agent-setup discover .   # scan + show the interview brief
npx repo-agent-setup answer . --id C-01 --value opencode --rationale "primary client"
# ... answer remaining questions shown by `discover --status`
npx repo-agent-setup install .    # interactive confirm, then generate
npx repo-agent-setup doctor .     # deterministic validation
```

OpenCode is the primary client. Claude Code, Codex and Cursor adapters are generated
only when requested via `--client`.

## CI / automation

A complete saved profile is required for `--yes`:

```sh
npx repo-agent-setup install . --profile web --client opencode --yes
npx repo-agent-setup doctor . --json
```

`--dry-run` performs no writes. Update and removal work the same way:

```sh
npx repo-agent-setup update . --dry-run
npx repo-agent-setup update .
npx repo-agent-setup remove . --dry-run
npx repo-agent-setup remove .
```

## What is written

`AGENTS.md`, `opencode.jsonc`, `.agents/skills/`, `.opencode/`, optional client adapters,
`docs/agents/`, `scripts/validate-agent-setup.mjs` and `.agent-setup-manifest.json`.
Working data lives in `.agent-setup/`; only `project-profile.yaml` is committed.

## Profiles

`minimal`, `web`, `mobile`, `backend`, `library`, `monorepo`, `custom`. The analyzer
proposes one; you confirm or override it. See `docs/profiles.md`.

## Safety

Writes are confined to an allowlist, hand edits are preserved with conflict proposals,
skills and MCP servers are keyless by construction, and secrets are never printed.
No credentials are written, no subprocess runs (except read-only `git rev-parse HEAD`),
and no git mutations occur. See `docs/troubleshooting.md` for doctor IDs and repairs.

## Prompts for agents

The CLI is used via `npx repo-agent-setup` — you do not need to clone the tool repository.
The skills the agent needs are available locally: the Superpowers workflow skills
(`brainstorming`, `writing-plans`, `test-driven-development`, `verification-before-completion`,
`requesting-code-review`, `finishing-a-development-branch`, and the others) that your
agent client already provides, plus the project skills in `.agents/skills/` that
`repo-agent-setup` generates. Use those directly; do not fetch or read the whole
`repo-agent-setup` repository.

### Existing project

```text
Install a project-specific agent setup into this existing repository using
repo-agent-setup. Use the CLI via `npx repo-agent-setup` — do not clone or read the
tool's GitHub repo. Work with the skills already available locally: the Superpowers
workflow skills (`brainstorming`, `writing-plans`, `test-driven-development`,
`verification-before-completion`, `requesting-code-review`, `finishing-a-development-branch`,
etc.) and the project skills in `.agents/skills/` that the installer generates.
First inspect the current state (`npx repo-agent-setup analyze .` or `discover .`) and
show me the proposed profile together with its evidence. Then walk through the
discovery interview one question at a time, explaining briefly why each question is
asked. After a plan is written, keep asking me one question at a time in the project
instead of stopping and waiting for me to write a message. After I answer, generate the artifacts with `npx repo-agent-setup install .`
and validate them with `npx repo-agent-setup doctor .`. Then run `/design-system` in
capture mode: read the existing theme, CSS variables, Tailwind config and components,
cite file:line evidence, and document the design in `docs/agents/DESIGN.md` (colors,
contrast, typography, spacing, motion, components, states, responsive, accessibility,
decisions). If `DESIGN.md` already exists, treat it as the source of truth and preserve
my edits. Do not overwrite foreign files, do not read secret values, do not change
application code, and do not create any commits. At the end, report what was written
and which conflict policies apply.
```

### New project (empty folder)

```text
This folder is completely empty — there is no code, no config and no repository yet.
Help me turn it into a new software project with a plan and a foundation.
Use `npx repo-agent-setup` for the CLI — do not clone or read the tool's GitHub repo.
Use the skills already available locally: the Superpowers workflow skills
(`brainstorming`, `writing-plans`, `test-driven-development`,
`verification-before-completion`, `requesting-code-review`,
`finishing-a-development-branch`, etc.) and the project skills in `.agents/skills/`
that the installer generates. Work with those directly.

1. Ask me what the project should do, who will use it, the intended platform/stack,
   the most important flows, what must be true for it to count as done, and any
   non-goals. Ask one question at a time and explain briefly why each matters.
2. From my answers, choose a profile (`minimal` is a safe default) and write a short
   project plan: purpose, users, critical flows, boundaries, success criteria, the
   proposed architecture areas and the skills/rules the agents will need. Show it to
   me, then keep asking one question at a time in the project until it is confirmed —
   do not stop and wait for me to write a message. Nothing is written before approval.
3. Record the answers with `npx repo-agent-setup answer . --id <id> --value <value>
   --rationale "<why>"`, run `npx repo-agent-setup plan .` to show the artifact list,
   then generate the foundation with `npx repo-agent-setup install .`: `AGENTS.md`,
   the skills, `docs/agents/`, the validator and the manifest.
4. Run `/design-system` in propose mode. Ask me one question at a time about the
   purpose and audience, colors, contrast target (WCAG AA/AAA), typography, spacing,
   radius, motion, components, UI features, responsive behavior and accessibility.
   Show me mockups (text sketches or an HTML preview), then keep asking one question at
   a time in the project until the design is approved — do not stop and wait for me to
   write a message. Then write the approved design to `docs/agents/DESIGN.md`.
5. Validate with `npx repo-agent-setup doctor .`, then briefly report the plan, the
   design decisions, which rules and skills now apply, and how to evolve the project
   later with `npx repo-agent-setup update . --dry-run`.

Do not invent facts from an empty folder — everything must come from my answers.
Do not read secret values, do not touch anything outside this folder, and do not
create commits.
```

## Global `/setup` command

The prompts above are also available as a global OpenCode command, so any session can start the
interview without cloning this repository or copying text around:

```sh
repo-agent-setup setup-command            # writes ~/.config/opencode/commands/setup.md
repo-agent-setup setup-command --check    # exit 1 when the file is missing or outdated
repo-agent-setup setup-command --print    # print it instead of writing
```

Use `--out <path>` for another location, for example a project's `.opencode/commands/setup.md`.
The generated command routes `/setup new`, `/setup exist`, `/setup update` and `/setup status`,
runs a preflight (Node, CLI, target state) and checks on every invocation whether it still
matches the installed CLI. Regenerate it after an update.

## Development

Node 22+, `npm test` (node:test), `npm run typecheck`, `npm run build`.
License: MIT.

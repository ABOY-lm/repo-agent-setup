# repo-agent-setup

Install a maintainable, project-specific AI agent setup into any software repository.

Following the Homarr pattern, the tool analyzes a target repository, runs a guided
discovery interview, and generates a concise `AGENTS.md`, on-demand skills with
`references/`, a read-only reviewer, commands, documentation, a standalone validator
and a manifest. Analysis happens before generation, and facts, assumptions and decisions
stay separate. Only agent artifacts are written: no application code, no secrets, no
network, no commits, no deploys.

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

The complete tool source, profiles, templates, examples and documentation live in the
GitHub repository: **https://github.com/ABOYrbx/repo-agent-setup**. Use that repository
as the source of truth for the CLI, flags, profiles and generated artifacts rather than
guessing from memory.

### Existing project

```text
Install a project-specific agent setup into this existing repository using
repo-agent-setup. The tool's source, profiles and docs are in the GitHub repo
https://github.com/ABOYrbx/repo-agent-setup — read or clone it first and follow its
README and docs/ as the source of truth for commands and flags.
First inspect the current state (`repo-agent-setup analyze .` or `discover .`) and show
me the proposed profile together with its evidence. Then walk through the discovery
interview one question at a time, explaining briefly why each question is asked. After
I answer, generate the artifacts with `repo-agent-setup install .` and validate them
with `repo-agent-setup doctor .`. Do not overwrite foreign files, do not read secret
values, do not change application code, and do not create any commits. At the end,
report what was written and which conflict policies apply.
```

### New project (empty folder)

```text
This folder is completely empty — there is no code, no config and no repository yet.
Help me turn it into a new software project with a plan and a foundation.
The tool's source, profiles and docs are in the GitHub repo
https://github.com/ABOYrbx/repo-agent-setup — read or clone it first and follow its
README and docs/ as the source of truth for commands and flags.

1. Ask me what the project should do, who will use it, the intended platform/stack,
   the most important flows, what must be true for it to count as done, and any
   non-goals. Ask one question at a time and explain briefly why each matters.
2. From my answers, choose a profile (`minimal` is a safe default) and write a short
   project plan: purpose, users, critical flows, boundaries, success criteria, the
   proposed architecture areas and the skills/rules the agents will need. Show it to
   me and let me correct it before anything is written.
3. Record the answers with `repo-agent-setup answer . --id <id> --value <value>
   --rationale "<why>"`, run `repo-agent-setup plan .` to show the artifact list, then
   generate the foundation with `repo-agent-setup install .`: `AGENTS.md`, the skills,
   `docs/agents/`, the validator and the manifest.
4. Validate with `repo-agent-setup doctor .`, then briefly report the plan, which
   rules and skills now apply, and how to evolve the project later with
   `repo-agent-setup update . --dry-run`.

Do not invent facts from an empty folder — everything must come from my answers.
Do not read secret values, do not touch anything outside this folder, and do not
create commits.
```

## Development

Node 22+, `npm test` (node:test), `npm run typecheck`, `npm run build`.
License: MIT.

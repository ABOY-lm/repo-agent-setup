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
GitHub repository: **https://github.com/ABOYrbx/repo-agent-setup** (private — the agent
needs access to read or clone it). Use that repository as the source of truth for the
CLI, flags, profiles and generated artifacts rather than guessing from memory.

### Existing project

```text
Install a project-specific agent setup into this existing repository using
repo-agent-setup. The tool's source, profiles and docs are in the private GitHub repo
https://github.com/ABOYrbx/repo-agent-setup — read or clone it first (I will grant
access) and follow its README and docs/ as the source of truth for commands and flags.
First inspect the current state (`repo-agent-setup analyze .` or `discover .`) and show
me the proposed profile together with its evidence. Then walk through the discovery
interview one question at a time, explaining briefly why each question is asked. After
I answer, generate the artifacts with `repo-agent-setup install .` and validate them
with `repo-agent-setup doctor .`. Do not overwrite foreign files, do not read secret
values, do not change application code, and do not create any commits. At the end,
report what was written and which conflict policies apply.
```

### New project

```text
Set up a project-specific agent configuration for this new repository using
repo-agent-setup. The tool's source, profiles and docs are in the private GitHub repo
https://github.com/ABOYrbx/repo-agent-setup — read or clone it first (I will grant
access) and follow its README and docs/ as the source of truth for commands and flags.
Since there is little code yet, start with the `minimal` profile and `opencode` as the
primary client. Run `repo-agent-setup discover .`, answer the catalog questions with
`answer` (one question at a time, each with a short rationale), then generate
`AGENTS.md`, the skills, the docs, the validator and the manifest via
`repo-agent-setup install .`. Check the result with `repo-agent-setup doctor .` and
briefly report which rules and skills now apply, and how to update them as the project
changes (`repo-agent-setup update . --dry-run`).
```

## Development

Node 22+, `npm test` (node:test), `npm run typecheck`, `npm run build`.
License: MIT.

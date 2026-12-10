
<!-- BEGIN:repo-agent-setup -->
## Purpose

Install and maintain a project-specific, Homarr-style AI agent setup in arbitrary software repositories.

## Source of truth

Current code and config → this file → the listed skills → `docs/agents/*` → model priors. Facts beat memory; code beats docs.

## Repository map

`src/analysis` — owner: analysis; evidence-backed repository facts; boundary: read-only
`src/discovery` — owner: discovery; question catalog, state, confidence; boundary: writes only .agent-setup/
`src/generate` — owner: generation; AGENTS.md, skills, docs, adapters; boundary: pure functions returning Artifacts
`src/core` — owner: core; paths, writes, hashing, JSONC, blocks; boundary: the only write path
`test` — owner: tests; node:test suites and fixtures; boundary: never touches the user home


## Boundaries

- generation never imports analysis internals, only AnalysisResult
- all writes go through src/core/plan.ts and are checked by src/core/paths.ts
- no network and no subprocess except read-only git rev-parse HEAD


## Commands

- `npm install` — install (safe for agents)
- `node src/bin.ts` — dev (safe for agents)
- `npm run build` — build (safe for agents)
- `npm test` — test (safe for agents)
- `node --test test/<file>.test.ts` — testFocused (safe for agents)
- `npx tsc --noEmit` — lint (safe for agents)
- `npx tsc --noEmit` — typecheck (safe for agents)
- `node scripts/examples.mjs --check` — e2e (ask first)


## Security

- Auth: none via none
- Sensitive data: target .env values, API keys, tokens
- Destructive actions require explicit approval: npm publish, git push --force, file deletion outside managed roots


## Contribution

feature branch, tests first, commit per task, final independent review

## Working rules

1. Surface assumptions before writing code; read the code instead of asking what it already answers.
2. Make the smallest change that satisfies the request; no orthogonal edits.
3. Touch only what was asked; leave unrelated files and boundaries alone.
4. Define success criteria, then loop until they are verified with evidence.

## Verification

Run `npm test`, read the output, then run `repo-agent-setup doctor .`. Follow the `verification` skill.

## Known contradictions and assumptions



## Skills

- `codebase-context` — architecture, package boundaries and pitfalls
- `verification` — canonical checks, CI parity and evidence rules
- `grill-plan` — stress-test assumptions before code
- `test-driven-development` — failing test before implementation
- `handoff` — carry intent and decisions to a fresh session
- `superpowers-flow` — local brainstorm → plan → TDD → review

## Github specific

Please only commit using the Github username of the configured gh cli or other configured account on the machine. If there isn't one configured ask the user which name.


<!-- END:repo-agent-setup -->

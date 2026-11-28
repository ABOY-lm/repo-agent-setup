# Architecture

Install and maintain a project-specific, Homarr-style AI agent setup in arbitrary software repositories.

## Areas

`src/analysis` — owner: analysis; evidence-backed repository facts; boundary: read-only
`src/discovery` — owner: discovery; question catalog, state, confidence; boundary: writes only .agent-setup/
`src/generate` — owner: generation; AGENTS.md, skills, docs, adapters; boundary: pure functions returning Artifacts
`src/core` — owner: core; paths, writes, hashing, JSONC, blocks; boundary: the only write path
`test` — owner: tests; node:test suites and fixtures; boundary: never touches the user home


## Dependency rules

- generation never imports analysis internals, only AnalysisResult
- all writes go through src/core/plan.ts and are checked by src/core/paths.ts
- no network and no subprocess except read-only git rev-parse HEAD


## Contracts

- `src/cli.ts` (library): CLI
- `.agent-setup-manifest.json` (json): manifest


Changing a package boundary requires a matching update to `AGENTS.md` and `codebase-context`.

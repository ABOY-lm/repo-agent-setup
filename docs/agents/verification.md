# Verification

## Canonical commands

- `npm install` — install (safe for agents)
- `node src/bin.ts` — dev (safe for agents)
- `npm run build` — build (safe for agents)
- `npm test` — test (safe for agents)
- `node --test test/<file>.test.ts` — testFocused (safe for agents)
- `npx tsc --noEmit` — lint (safe for agents)
- `npx tsc --noEmit` — typecheck (safe for agents)
- `node scripts/examples.mjs --check` — e2e (ask first)


## CI parity

- npm test
- npx tsc --noEmit
- npm run build
- npm pack
- node scripts/validate-agent-setup.mjs


## Evidence

- test output
- doctor output
- generated tree snapshots


Run the focused command that covers the change. Do not run broad suites, Docker builds or end-to-end tests by default. A check counts as passed only when its output was read; state honestly what was not verified.

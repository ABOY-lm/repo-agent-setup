---
name: codebase-context
description: Use when locating code, choosing a package boundary, or checking src/analysis before adding a helper in repo-agent-setup, src/analysis, src/discovery
---

# Codebase Context

## Core Principle

Orient from the current checkout; repository facts override memory.

## When to Use

- Before editing in src/analysis
- When a task crosses modules, contracts or platform boundaries


## When Not to Use

- The task is unrelated to this domain
- The user only wants a general explanation


## Workflow

1. Read `AGENTS.md` and the nearest manifest for src/analysis.
2. Reuse existing public entrypoints; search for a helper before adding one.
3. Read [architecture.md](references/architecture.md) when crossing a module boundary.
4. Re-check paths and commands before documenting them.


## Quick Reference

- areas: src/analysis, src/discovery, src/generate, src/core, test
- contracts: src/cli.ts (library), .agent-setup-manifest.json (json)
- boundaries: generation never imports analysis internals, only AnalysisResult, all writes go through src/core/plan.ts and are checked by src/core/paths.ts, no network and no subprocess except read-only git rev-parse HEAD


## Common Mistakes

- Inventing a command that is not in the manifest
- Assuming a file exists without reading it


## Stop Conditions

- Stop when the change leaves the owning module and ask before crossing a boundary
- Stop when evidence is missing


## References

- [architecture.md](references/architecture.md)
- [common.md](references/common.md)


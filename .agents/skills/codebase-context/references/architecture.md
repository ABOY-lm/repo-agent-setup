# Architecture

- src/analysis
- src/discovery
- src/generate
- src/core
- test

## Boundaries

- generation never imports analysis internals, only AnalysisResult
- all writes go through src/core/plan.ts and are checked by src/core/paths.ts
- no network and no subprocess except read-only git rev-parse HEAD

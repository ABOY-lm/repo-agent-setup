# Checklist

- canonical command: `npm test`
- contract: src/cli.ts (library)
- contract: .agent-setup-manifest.json (json)
- boundary: generation never imports analysis internals, only AnalysisResult
- boundary: all writes go through src/core/plan.ts and are checked by src/core/paths.ts
- boundary: no network and no subprocess except read-only git rev-parse HEAD

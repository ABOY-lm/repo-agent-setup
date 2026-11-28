# Verification

## Canonical commands

{{#each commands}}{{this}}
{{/each}}

## CI parity

{{#each ciChecks}}- {{this}}
{{/each}}

## Evidence

{{#each evidence}}- {{this}}
{{/each}}

Run the focused command that covers the change. Do not run broad suites, Docker builds or end-to-end tests by default. A check counts as passed only when its output was read; state honestly what was not verified.

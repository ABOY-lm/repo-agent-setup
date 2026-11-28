# Architecture

{{purpose}}

## Areas

{{#each mapRows}}{{this}}
{{/each}}

## Dependency rules

{{#each boundaries}}- {{this}}
{{/each}}

## Contracts

{{#each contracts}}- {{this}}
{{/each}}

Changing a package boundary requires a matching update to `AGENTS.md` and `codebase-context`.

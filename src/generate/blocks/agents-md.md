## Purpose

{{purpose}}

## Source of truth

Current code and config → this file → the listed skills → `docs/agents/*` → model priors. Facts beat memory; code beats docs.

## Repository map

{{#each mapRows}}{{this}}
{{/each}}

## Boundaries

{{#each boundaries}}- {{this}}
{{/each}}

## Commands

{{#each commands}}{{this}}
{{/each}}

## Security

{{#each security}}- {{this}}
{{/each}}

## Contribution

{{contribution}}

## Working rules

1. Surface assumptions before writing code; read the code instead of asking what it already answers.
2. Make the smallest change that satisfies the request; no orthogonal edits.
3. Touch only what was asked; leave unrelated files and boundaries alone.
4. Define success criteria, then loop until they are verified with evidence.
5. After writing a plan or design, ask the next question yourself in this project; never end the turn and wait for the user to write a message.

## Verification

{{verification}}

## Known contradictions and assumptions

{{#each contradictions}}- {{this}}
{{/each}}

## Skills

{{#each skills}}- {{this}}
{{/each}}

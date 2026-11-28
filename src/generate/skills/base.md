---
name: {{id}}
description: {{description}}
---

# {{title}}

## Core Principle

{{principle}}

## When to Use

{{#each whenList}}- {{this}}
{{/each}}

## When Not to Use

{{#each notWhenList}}- {{this}}
{{/each}}

## Workflow

{{#each workflow}}{{this}}
{{/each}}

## Quick Reference

{{#each quick}}- {{this}}
{{/each}}

## Common Mistakes

{{#each mistakes}}- {{this}}
{{/each}}

## Stop Conditions

{{#each stops}}- {{this}}
{{/each}}

## References

{{#each references}}- [{{this}}](references/{{this}})
{{/each}}

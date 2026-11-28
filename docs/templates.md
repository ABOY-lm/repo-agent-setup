# Template contract

Skill templates live in `src/generate/skills/base.md`; documentation and AGENTS.md
blocks live in `src/generate/blocks/`. The renderer supports `{{name}}`,
`{{#if name}}` and `{{#each items}}`; undefined variables are an error.

Every skill has frontmatter `name` (kebab-case) and a `description` starting with
“Use when”, followed by Core Principle, When to Use, When Not to Use, Workflow,
Quick Reference, Common Mistakes, Stop Conditions and References. Heavy detail goes
in `references/`. Every path and command in a skill must come from the project profile.

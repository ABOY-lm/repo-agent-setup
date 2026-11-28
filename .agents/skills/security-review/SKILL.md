---
name: security-review
description: Use when reviewing auth, permissions or sensitive data in src/analysis (none) in repo-agent-setup, src/analysis, src/discovery
---

# Security Review

## Core Principle

Treat permissions and destructive actions as security boundaries, not details.

## When to Use

- A change touches auth, roles, credentials or destructive actions


## When Not to Use

- The task is unrelated to this domain
- The user only wants a general explanation


## Workflow

1. Locate the ownership and permission check near src/analysis.
2. Verify no credential is written to a file.
3. Run `npm test` with a focused security test.


## Quick Reference

- auth: none
- no credentials in generated files


## Common Mistakes

- Inventing a command that is not in the manifest
- Assuming a file exists without reading it


## Stop Conditions

- Stop when the change leaves the owning module and ask before crossing a boundary
- Stop when evidence is missing


## References

- [checklist.md](references/checklist.md)


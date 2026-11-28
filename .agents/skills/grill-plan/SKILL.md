---
name: grill-plan
description: Use when planning a feature or change in src/analysis; stress-testing assumptions before code in repo-agent-setup, src/analysis, src/discovery
---

# Grill Plan

## Core Principle

A shared understanding before code beats a wrong assumption corrected after code.

## When to Use

- A feature or refactor needs a plan
- A requirement feels vague or contradictory


## When Not to Use

- The change is a one-line fix
- The user only wants an explanation


## Workflow

1. Ask one question at a time and explain briefly why each matters.
2. If a question can be answered from the codebase, read it instead of asking.
3. Write a short plan covering purpose, boundaries, success criteria in src/analysis.
4. Show the plan and let the user correct it before any file is changed.


## Quick Reference

- one question at a time
- read code before asking
- correct the plan before code


## Common Mistakes

- Charging ahead on a vague plan
- Asking questions the code already answers


## Stop Conditions

- Stop when the user changes the goal
- Stop when success criteria are still unclear


## References

- [checklist.md](references/checklist.md)


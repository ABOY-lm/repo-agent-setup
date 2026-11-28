# Homarr structural reference

This example documents the *structure* used by repo-agent-setup. No application-specific
content from Homarr is copied here: no framework names, package names or domain logic.

The pattern is:

- a concise root `AGENTS.md` with source-of-truth order, commands, boundaries and owners,
- skills loaded on demand from a portable `.agents/skills/` tree,
- heavy detail in `references/` files that the agent reads only when needed,
- official documentation through keyless MCP servers with a Markdown fallback,
- a read-only reviewer,
- targeted validation rather than broad suites,
- evidence and contribution rules for agent-assisted changes,
- skill evaluations that distinguish baseline, application and pressure cases.

A target repository receives this structure populated from its own analysis and discovery
answers. See `examples/nextjs-web`, `examples/expo-mobile` and `examples/fastapi-backend`
for complete generated setups.

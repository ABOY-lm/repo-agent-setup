This folder is completely empty — there is no code, no config and no repository yet.
Help me turn it into a new software project with a plan and a foundation.
Use `npx repo-agent-setup` for the CLI — do not clone or read the tool's GitHub repo.
Use the skills already available locally: the Superpowers workflow skills
(`brainstorming`, `writing-plans`, `test-driven-development`,
`verification-before-completion`, `requesting-code-review`,
`finishing-a-development-branch`, etc.) and the project skills in `.agents/skills/`
that the installer generates. Work with those directly.

1. Ask me what the project should do, who will use it, the intended platform/stack,
   the most important flows, what must be true for it to count as done, and any
   non-goals. Ask one question at a time and explain briefly why each matters.
2. From my answers, choose a profile (`minimal` is a safe default) and write a short
   project plan: purpose, users, critical flows, boundaries, success criteria, the
   proposed architecture areas and the skills/rules the agents will need. Show it to
   me, then keep asking one question at a time in the project until it is confirmed —
   do not stop and wait for me to write a message. Nothing is written before approval.
3. Record the answers with `npx repo-agent-setup answer . --id <id> --value <value>
   --rationale "<why>"`, run `npx repo-agent-setup plan .` to show the artifact list,
   then generate the foundation with `npx repo-agent-setup install .`: `AGENTS.md`,
   the skills, `docs/agents/`, the validator and the manifest.
4. Run `/design-system` in propose mode. Ask me one question at a time about the
   purpose and audience, colors, contrast target (WCAG AA/AAA), typography, spacing,
   radius, motion, components, UI features, responsive behavior and accessibility.
   Show me mockups (text sketches or an HTML preview), then keep asking one question at
   a time in the project until the design is approved — do not stop and wait for me to
   write a message. Then write the approved design to `docs/agents/DESIGN.md`.
5. Validate with `npx repo-agent-setup doctor .`, then briefly report the plan, the
   design decisions, which rules and skills now apply, and how to evolve the project
   later with `npx repo-agent-setup update . --dry-run`.

Do not invent facts from an empty folder — everything must come from my answers.
Do not read secret values, do not touch anything outside this folder, and do not
create commits.

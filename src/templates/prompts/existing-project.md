Install a project-specific agent setup into this existing repository using
repo-agent-setup. Use the CLI via `npx repo-agent-setup` — do not clone or read the
tool's GitHub repo. Work with the skills already available locally: the Superpowers
workflow skills (`brainstorming`, `writing-plans`, `test-driven-development`,
`verification-before-completion`, `requesting-code-review`, `finishing-a-development-branch`,
etc.) and the project skills in `.agents/skills/` that the installer generates.
First inspect the current state (`npx repo-agent-setup analyze .` or `discover .`) and
show me the proposed profile together with its evidence. Then walk through the
discovery interview one question at a time, explaining briefly why each question is
asked. After a plan is written, keep asking me one question at a time in the project
instead of stopping and waiting for me to write a message. After I answer, generate the artifacts with `npx repo-agent-setup install .`
and validate them with `npx repo-agent-setup doctor .`. Then run `/design-system` in
capture mode: read the existing theme, CSS variables, Tailwind config and components,
cite file:line evidence, and document the design in `docs/agents/DESIGN.md` (colors,
contrast, typography, spacing, motion, components, states, responsive, accessibility,
decisions). If `DESIGN.md` already exists, treat it as the source of truth and preserve
my edits. Do not overwrite foreign files, do not read secret values, do not change
application code, and do not create any commits. At the end, report what was written
and which conflict policies apply.

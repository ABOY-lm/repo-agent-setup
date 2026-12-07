---
description: "Run repo-agent-setup: /setup new, /setup exist, /setup update, /setup status"
agent: build
subagent: false
---

Reply in the language the user writes in.

The **New project** and **Existing project** sections are the prompts shipped with this CLI
version, taken from the repo-agent-setup README. Do not edit them; regenerate the file with
`repo-agent-setup setup-command`.

!`repo-agent-setup setup-command --check --quiet 2>&1`

## Mode

`$1`, case-insensitive:

| Value | Flow |
| --- | --- |
| `new` | New project (below) |
| `exist`, `existing` | Existing project (below) |
| `update` | Update (below) |
| `status` | Status (below) |
| empty | Auto-detect (below) |
| anything else | Print the usage and end the turn |

```text
/setup new [path]      set up an empty project
/setup exist [path]    set up an existing repository
/setup update [path]   update an installed setup
/setup status [path]   show state and open questions
```

## Target

- Without `$2` the target is the current session folder, `.`.
- With `$2`: create it for `new` only (`mkdir -p`); otherwise it must exist. Replace the target
  `.` in every CLI call with this path (`install .` → `install /path`) and use absolute paths
  for files. Say once that the session stays in the old folder.
- "Empty" means no files other than `.git`.

## Preflight

Before every mode except the usage, briefly and without asking:

1. `node -v` must be ≥ 22.18; otherwise stop and name the upgrade.
2. Check `repo-agent-setup --version`. If the binary is missing, offer the install and stop
   until it exists:
   `curl -fsSL https://github.com/ABOYrbx/repo-agent-setup/releases/latest/download/install.sh | sh`
3. Check the target: exists, empty, git repo, `.agent-setup-manifest.json`, `AGENTS.md`.
4. Print one line: `preflight: node vX · repo-agent-setup vY · target=… · manifest=yes/no`.
5. If the line above says `outdated` or `missing`, run `repo-agent-setup setup-command` and ask
   the user to call `/setup` once more.

Use the installed binary, never `npx` (the package is not on the npm registry), and never clone
or read the repo-agent-setup repository.

## Auto-detect (no argument)

1. `.agent-setup-manifest.json` exists → print **Status** and ask whether `update` should run.
2. Folder is empty → start **New project**.
3. Otherwise → start **Existing project**.

Say in one sentence what was detected, then start; the user can stop at any time.

## Update

Only when `.agent-setup-manifest.json` exists, otherwise point to `exist` or `new`.

1. Run `repo-agent-setup update <target> --dry-run` and show the changes.
2. After approval run `repo-agent-setup update <target>`.
3. Run `repo-agent-setup doctor <target>`, read the output, report the result. If the target has
   `.agents/skills/verification`, follow it for the check.

## Status

1. Name profile, `setupVersion` and `generatedAt` from `.agent-setup-manifest.json`.
2. `repo-agent-setup discover <target> --status` for open questions and confidence.
3. `repo-agent-setup doctor <target> --json` for errors and warnings.
4. Briefly say what fits next (`answer`, `install`, `update` or `doctor`).

## New project

If the folder is not empty, stop and suggest `/setup exist`; the prompt below assumes an empty
folder. If the session history is long, suggest once to start a fresh session for the
interview. Record every answer immediately with `answer` so an interruption loses nothing —
step 3 below only confirms it. After each answer show
`repo-agent-setup discover <target> --status`. If `.opencode/commands/design-system.md` does
not exist after the install, use `.agents/skills/design-system/SKILL.md`; if both are missing,
skip the design step with a note.

<!-- BEGIN:README:New project -->
{{NEW_PROJECT_PROMPT}}
<!-- END:README:New project -->

## Existing project

If the folder is empty, stop and suggest `/setup new`. Record every answer immediately with
`answer` and show `repo-agent-setup discover <target> --status` afterwards. If
`.opencode/commands/design-system.md` does not exist, use
`.agents/skills/design-system/SKILL.md`; if both are missing, skip the design step with a note.

<!-- BEGIN:README:Existing project -->
{{EXISTING_PROJECT_PROMPT}}
<!-- END:README:Existing project -->

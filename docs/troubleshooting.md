# Troubleshooting

`repo-agent-setup doctor <repo>` prints stable diagnostic IDs. Common ones:

| ID | Meaning | Repair |
|---|---|---|
| `manifest-missing` | No setup installed | `repo-agent-setup install . --yes` |
| `manifest-outside-roots` | Manifest lists a path outside the allowlist | Remove the entry by hand |
| `required-file-missing` | A generated file was deleted | `repo-agent-setup update .` |
| `skill-missing` / `skill-reference-missing` | Skill or reference file missing | `repo-agent-setup update .` |
| `skill-eval-missing` | No evaluation case for a skill | `repo-agent-setup update .` |
| `secret-detected` | A secret pattern was found | Remove the value; the report never prints it |
| `symlink-missing` | Client link was removed | `repo-agent-setup doctor . --fix` |
| `stale-proposal` | Leftover `<path>.agent-setup-new` | `repo-agent-setup doctor . --fix` |
| `reviewer-writable` | Reviewer can edit files | Restore read-only permissions |
| `profile-incomplete` | Discovery below 0.8 confidence | Answer remaining `discover --status` questions |
| `setup-outdated` | Setup version older than CLI | `repo-agent-setup update . --dry-run` |
| `boundary-drift` | Manifests changed since install | Expected after dependency edits |

`doctor --json` emits machine-readable output. `doctor --fix` only repairs safe items;
everything else prints a command for you to run.

Conflicts during update are never overwritten: a `<path>.agent-setup-new` proposal is
written instead. Review it manually, then re-run `update`.

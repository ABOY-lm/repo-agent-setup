# repo-agent-setup

Install a maintainable, project-specific AI agent setup into any software repository.

The tool analyzes a target repository, runs a guided discovery interview, and generates
a concise `AGENTS.md`, on-demand skills, a read-only reviewer, commands, documentation,
a standalone validator and a manifest. It never changes application code, reads secrets,
calls the network, commits, or deploys.

## Five-minute path

```sh
npx repo-agent-setup discover .   # scan + show the interview brief
npx repo-agent-setup answer . --id C-01 --value opencode --rationale "primary client"
# ... answer remaining questions shown by `discover --status`
npx repo-agent-setup install .    # interactive confirm, then generate
npx repo-agent-setup doctor .     # deterministic validation
```

OpenCode is the primary client. Claude Code, Codex and Cursor adapters are generated
only when requested via `--client`.

## CI / automation

A complete saved profile is required for `--yes`:

```sh
npx repo-agent-setup install . --profile web --client opencode --yes
npx repo-agent-setup doctor . --json
```

`--dry-run` performs no writes. Update and removal work the same way:

```sh
npx repo-agent-setup update . --dry-run
npx repo-agent-setup update .
npx repo-agent-setup remove . --dry-run
npx repo-agent-setup remove .
```

## What is written

`AGENTS.md`, `opencode.jsonc`, `.agents/skills/`, `.opencode/`, optional client adapters,
`docs/agents/`, `scripts/validate-agent-setup.mjs` and `.agent-setup-manifest.json`.
Working data lives in `.agent-setup/`; only `project-profile.yaml` is committed.

## Profiles

`minimal`, `web`, `mobile`, `backend`, `library`, `monorepo`, `custom`. The analyzer
proposes one; you confirm or override it. See `docs/profiles.md`.

## Safety

Writes are confined to an allowlist, hand edits are preserved with conflict proposals,
skills and MCP servers are keyless by construction, and secrets are never printed.
See `docs/troubleshooting.md` for doctor IDs and repairs.

## Kurzbeschreibung

`repo-agent-setup` baut eine wartbare, projektspezifische Agenten-Konfiguration nach dem
Homarr-Muster: kurze Regeln in `AGENTS.md`, bei Bedarf ladbare Skills mit `references/`,
ein read-only Reviewer, Commands, Doku, Validator und Manifest. Analysiert wird vor dem
Generieren; Fakten, Annahmen und Entscheidungen bleiben getrennt. Es werden nur
Agenten-Artefakte geschrieben — keine Anwendungsdateien, keine Secrets, kein Netzwerk,
keine Git-Änderungen.

## Prompts für Agenten

### Bestehendes Projekt

```text
Installiere in diesem bestehenden Repository eine projektspezifische Agenten-Konfiguration
mit repo-agent-setup. Analysiere zuerst den Ist-Zustand (`repo-agent-setup analyze .`
bzw. `discover .`) und zeige mir den vorgeschlagenen Profil und die Belege. Führe dann die
Discovery-Interview-Fragen eine nach der anderen mit mir durch und begründe jeweils, warum
sie gestellt wird. Nachdem ich die Fragen beantwortet habe, generiere die Artefakte mit
`repo-agent-setup install .` und validiere mit `repo-agent-setup doctor .`. Überschreibe
keine fremden Dateien, lies keine Secret-Werte, ändere keine Anwendungsdateien und mache
keine Commits. Zeige mir am Ende, was geschrieben wurde und welche Conflict-Policies greifen.
```

### Neues Projekt

```text
Richte für dieses neue Repository eine projektspezifische Agenten-Konfiguration mit
repo-agent-setup ein. Da noch wenig Code vorhanden ist, starte mit dem Profil `minimal`
und dem Primary Client `opencode`. Nutze `repo-agent-setup discover .`, beantworte die
Catalog-Fragen mit `answer` (eine Frage pro Schritt, jeweils mit Kurzbegründung), und
erzeuge dann `AGENTS.md`, die Skills, die Docs, den Validator und das Manifest via
`repo-agent-setup install .`. Prüfe das Ergebnis mit `repo-agent-setup doctor .` und
berichte kurz, welche Regeln und Skills jetzt gelten und wie ich sie bei Änderungen
am Projekt aktualisiere (`repo-agent-setup update . --dry-run`).
```

## Development

Node 22+, `npm test` (node:test), `npm run typecheck`, `npm run build`.
License: MIT.

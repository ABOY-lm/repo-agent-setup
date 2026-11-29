# Design-System-Skill — Kurzdesign

Datum: 2026-11-29
Status: vorgeschlagen

## Intention

Agenten sollen bei Projekten ein Design verstehen und festhalten: bei bestehenden
Projekten durch Inspektion, bei neuen Projekten durch eine geführte Befragung mit
anschließenden Mockups. Ergebnis ist eine `DESIGN.md`, die als Source of Truth für
UI-Entscheidungen dient.

## Ziele / Non-Goals

- Ziele: `design-system`-Skill mit zwei Modi, `/design-system`-Command, umfassende
  Referenz-Checkliste, `DESIGN.md` als Artefakt des Agenten (nicht des Installers).
- Non-Goals: kein Root-`DESIGN.md`, keine Änderung an `MANAGED_ROOTS`, kein
  generiertes DESIGN-Skelett bei `install`, keine echten Mockup-Dateien im Repo.
- Anti-Goals: den Agenten raten lassen statt zu fragen; bestehende User-Dateien
  überschreiben; Design-Entscheidungen ohne Belege dokumentieren.

## Constraints

- `docs/agents/**` ist bereits allowlisted — `DESIGN.md` landet dort.
- Skills folgen dem bestehenden `base.md`-Template und der `descriptor()`-Logik.
- Commands folgen `generateCommands` in `src/generate/commands.ts`.
- Keine neuen externen Abhängigkeiten, kein Netzwerk.

## Ansätze

- A (gewählt): Nur Skill + Command + Referenz. Minimaler Eingriff, keine
  Schreib-Grenze erweitert, kein Konflikt mit Nutzer-Edits. Der Agent erzeugt
  `docs/agents/DESIGN.md` zur Laufzeit.
- B: zusätzlich generiertes Skelett + `doctor`-Check. Mehr Artefakte, aber
  Update-Konflikte, sobald der Nutzer die Datei bearbeitet.
- C: Root-`DESIGN.md` als Managed Artefakt. Konventionell, aber erweitert
  `MANAGED_ROOTS` und bricht das „keine Admin-Dateien"-Muster.

## Umsetzung (Entscheidungen)

1. Neuer Skill `design-system` in `selectSkills`-MANDATORY (wie die sechs Core-Skills).
2. `descriptor('design-system')` mit zwei Modi:
   - **Existierendes Projekt:** Theme-Dateien, CSS/Tailwind-Tokens, Komponenten,
     Farben, Kontrast, Typografie, Spacing, Radius, Motion, Responsive, A11y lesen;
     Belege (Datei:Zeile) sammeln; `docs/agents/DESIGN.md` schreiben.
   - **Neues / leeres Projekt:** eine Frage nach der anderen zu Zweck, Zielgruppe,
     gewünschter Wirkung, Farbpalette, Kontrastziel (WCAG AA/AAA), Typografie,
     Spacing/Radius, Motion, Komponenten, Features, Responsive und A11y; danach
     Mockups (Text-Skizzen oder HTML-Vorschau) zeigen, freigeben lassen, dann
     `DESIGN.md` schreiben.
3. Referenz `design-checklist.md` mit allen Abschnitten und Beispielen (Tokens,
   Kontrast-Matrix, Typografie-Skala, Spacing-Skala, Motion-Regeln, Zustände,
   Responsive-Breakpoints, A11y-Checks, Offene Fragen, Entscheidungen).
4. Command `/design-system` in `generateCommands` und in `generateAdapter` aktivieren.
5. `AGENTS.md`-Skill-Liste ergänzen; README-Prompts um Design-Schritt erweitern.
6. Tests zuerst: Skill-Auswahl, Workflow-Inhalt, Referenz existiert, Command,
   AGENTS.md-Eintrag, README-Prompts.

## Offen an den Builder

Nichts — alle Entscheidungen sind getroffen. Mockups werden als Text-Skizzen
oder HTML-Vorschau durch den Agenten erzeugt, nicht als Repo-Artefakte gespeichert.

# Winner Lab: Konventionen für Claude Code

Winner Lab zeigt SkyVisory-Kunden jede Woche, welche Meta-Ads sie stoppen, skalieren, iterieren oder weiter testen sollen, mit einem Satz Begründung nach den SkyVisory-Regeln. Der vollständige Bauplan steht in `docs/plan.md` und ist die Quelle der Wahrheit. Bei Widerspruch gilt der Plan, nicht diese Datei.

## Arbeitsweise

- Strikt phasenweise nach `docs/plan.md` Abschnitt 9. Keine Arbeit an einer späteren Phase, solange die aktuelle nicht freigegeben ist.
- Nach jeder Phase: `npm run check` grün, kurzer Bericht in `docs/progress.md`, dann auf Freigabe von Alexej warten.
- API-Details (Meta, Anthropic, Supabase, Vercel) vor dem Einbau in der aktuellen Dokumentation prüfen und die Quelle im Code-Kommentar oder in `docs/` nennen. Nichts aus dem Gedächtnis annehmen. Wenn etwas unklar ist: nachfragen statt raten.
- Annahmen, die noch nicht verifiziert sind, im Code mit `UNVERIFIZIERT:` markieren und in der Phasen-Doku auflisten.

## Struktur

```
/apps/web            Next.js App (ab Phase 2)
/packages/engine     Regel-Engine, reine Funktionen, keine I/O (ab Phase 1)
/packages/meta       Meta-Client (nur lesend) und CSV-Import
/packages/report     Wochenbericht als Markdown und CLI (ab Phase 1)
/config/accounts     Konfiguration je Kunde (nur example.json im Repo)
/supabase            Migrationen, RLS-Policies, Seed (ab Phase 2)
/docs                plan.md, phase0.md, progress.md, rules.md
/scripts             Repo-Hilfsskripte (z. B. Em-Dash-Prüfung)
```

## Befehle

- `npm install` installiert alle Workspaces.
- `npm run check` = Typecheck + Tests + Em-Dash-Prüfung. Muss vor jedem Commit grün sein.
- `npm test` führt Vitest aus, `npm run typecheck` prüft TypeScript.
- `npm run spike:meta -- --account <act_id>` zieht 30 Tage Ad-Level-Daten über die Meta API (braucht `.env`).
- `npm run import:csv -- --file <pfad.csv> [--conversion-column "<Spalte>"]` liest einen Ads-Manager-Export.
- `npm run report -- --account <id> --week <JJJJ-WW> [--csv <datei> | --snapshot <datei>] [--sample 10] [--out <datei.md>]` erzeugt den Wochenbericht (Konfiguration in `config/accounts/<id>.json`).
- `npm run demo:report` zeigt den Bericht für das synthetische Demo-Konto.

## Code-Konventionen

- TypeScript strict, ESM, Node 22. Bezeichner und Code-Kommentare auf Englisch.
- `packages/engine` bleibt frei von I/O: keine Netzwerk-, Datei- oder Datenbankzugriffe, kein `Date.now()` ohne Übergabe von außen. Eingabe sind Tagesmetriken plus Regelset, Ausgabe ist pro Ad Status, Begründung und Regel-Key.
- `packages/meta` darf nur lesen. Der Client kennt ausschließlich GET-Requests. Niemals in ein Ad Account schreiben.
- Geldbeträge in der Kontowährung als Zahl mit Dezimalstellen, Datumswerte als `YYYY-MM-DD` in der Zeitzone des Ad Accounts.
- Fehler und Warnungen, die ein Kunde sehen kann, als Code plus Parameter zurückgeben und erst über den i18n-Katalog in Text übersetzen.

## Texte und Sprache

- Oberflächentexte auf Deutsch in Du-Form, immer über einen i18n-Katalog (kein hartkodierter UI-Text in Komponenten).
- Doku in `docs/` auf Deutsch.
- Keine Em-Dashes (Unicode U+2014) in Oberflächentexten, Doku, Code-Kommentaren und Commit-Messages. `npm run check:dashes` prüft das.

## Sicherheit

- Keine Secrets im Repo, nur `.env.example`. `.env` und `data/` sind in `.gitignore`.
- Tokens, App Secrets und Webhook-URLs nie loggen und in Fehlermeldungen schwärzen.
- Nur aggregierte Ad-Daten, keine personenbezogenen Daten von Endkunden.
- Hosting und Datenbank in der EU (Frankfurt), Row Level Security pro Workspace (ab Phase 2).

## Git

- Kleine Commits im Conventional-Commits-Format, z. B. `feat(meta): add read-only insights client`, `test(meta): cover csv decimal comma`, `docs: add phase 0 report`.
- Commit-Messages auf Englisch, ohne Em-Dashes.

# Fortschritt

## Phase 0: Spike Meta-Zugang (13.12.2026)

**Status:** Freigegeben am 13.12.2026. `npm run check` grün (32 Tests). Live-Lauf gegen einen Testkunden steht noch aus (siehe unten).

Erledigt:

- `CLAUDE.md` mit Konventionen, Bauplan als `docs/plan.md`.
- Monorepo mit npm Workspaces, TypeScript strict, Vitest, Prüfung auf Em-Dashes.
- `packages/meta`: Meta-Client nur mit GET (Graph API v27.0), Paging, appsecret_proof, Backoff bei Drosselung, Tokens werden in Fehlern geschwärzt.
- Normalisierung auf das Datenmodell `ad_metrics_daily` und Liste aller `action_type`-Werte zur Wahl des Ziel-Events.
- Spike-Skript `npm run spike:meta` mit Tabellen und Checks.
- CSV-Import `npm run import:csv` mit Spaltenvorlage, englischen und deutschen Spaltennamen, strenger Prüfung und deutschen Fehlermeldungen.
- Bericht mit Quellen und Checkliste: `docs/phase0.md`.

Noch offen aus Phase 0:

- Live-Lauf mit System-User-Token gegen einen Testkunden (Checkliste in `docs/phase0.md` Abschnitt 7).
- Klären, ob App Review und Business Verification nötig sind. Falls ja, sofort beantragen.
- Echter CSV-Export eines Testkunden zum Abgleich der Spaltennamen.
- Ziel-Event und Ziel-CPA je Testkunde (Plan Abschnitt 12).

## Phase 1: Engine und Wochenbericht ohne Oberfläche (13.12.2026)

**Status:** Code fertig, `npm run check` grün (146 Tests, davon 71 Engine und 43 Bericht). Wartet auf die Abnahme mit Testkunde 1 und auf Freigabe.

Erledigt:

- `packages/engine`: reine Regel-Engine ohne I/O. Eingabe Tagesmetriken, Regelset und Woche, Ausgabe je aktiver Ad Status, Spalte, Regel-Key, Begründung als Code mit Parametern und drei Kennzahlen. Dazu Wochenzusammenfassung (Spend, Conversions, CPA gegen Ziel, Kreativmix) und Warnungen.
- Alle acht Regeln aus Plan 6.2 plus Tracking-Schutz, Startwerte pro Kunde änderbar und geprüft. Geld in ganzen Cent, Grenzwerte ohne Rundungsfehler.
- Tests: mindestens 3 Fälle je Regel, jeweils knapp unter, genau auf und knapp über der Grenze, dazu Reihenfolge, Wochenlogik und Kreativmix.
- `packages/report`: `npm run report -- --account <id> --week <JJJJ-WW>` erzeugt den Markdown-Bericht mit Kopfzeile, den vier Spalten (Stoppen, Skalieren, Iterieren, Weiter testen), Begründung und Regel-Label je Ad. Datenquelle wahlweise Meta API, CSV-Export (`--csv`) oder gespeicherter Abzug (`--snapshot`). Konfiguration je Kunde in `config/accounts/<id>.json` (nicht im Repo, Muster `example.json`).
- Option `--sample 10` hängt eine Stichprobe für den Coach-Abgleich an (je Woche fest, reihum über die Spalten), Option `--out` speichert den Bericht.
- Alle Berichts- und Fehlertexte über i18n-Kataloge (`packages/engine/src/i18n/de.ts`, `packages/report/src/i18n/de.ts`), Du-Form.
- Synthetisches Demo-Konto mit 12 Ads, das jede Regel einmal auslöst: `npm run demo:report`. Ein End-to-End-Test prüft jede Entscheidung.
- Regeldoku mit Reihenfolge, Grenzwerten und offenen Annahmen: `docs/rules.md`.

Nicht verifiziert:

- Der Bericht lief noch nicht gegen echte Daten eines Testkunden, nur gegen das Demo-Konto und Test-Fixtures. Der API-Weg ist bisher nur über die Tests des Meta-Clients abgedeckt.
- Zehn Annahmen zu den Regeln (A1 bis A10 in `docs/rules.md` Abschnitt 6) sind mit den Coaches zu klären.

Offen für die Abnahme:

- Ziel-Event und Ziel-CPA für Testkunde 1, außerdem die Zuordnung Iteration zu Parent-Ad (`parents`), falls der Kreativmix stimmen soll.
- Daten von Testkunde 1: Token für den API-Weg oder ein CSV-Export mit Tageszeilen je Ad (Spaltenvorlage `packages/meta/templates/winner-lab-vorlage.csv`).
- Coach füllt die Stichprobe aus, Ziel mindestens 8 von 10 (Ablauf in `docs/rules.md` Abschnitt 7).

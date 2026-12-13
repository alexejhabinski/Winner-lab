# Fortschritt

## Phase 0: Spike Meta-Zugang (13.12.2026)

**Status:** Code fertig, `npm run check` grün (32 Tests). Wartet auf Live-Lauf und Freigabe.

Erledigt:

- `CLAUDE.md` mit Konventionen, Bauplan als `docs/plan.md`.
- Monorepo mit npm Workspaces, TypeScript strict, Vitest, Prüfung auf Em-Dashes.
- `packages/meta`: Meta-Client nur mit GET (Graph API v27.0), Paging, appsecret_proof, Backoff bei Drosselung, Tokens werden in Fehlern geschwärzt.
- Normalisierung auf das Datenmodell `ad_metrics_daily` und Liste aller `action_type`-Werte zur Wahl des Ziel-Events.
- Spike-Skript `npm run spike:meta` mit Tabellen und Checks.
- CSV-Import `npm run import:csv` mit Spaltenvorlage, englischen und deutschen Spaltennamen, strenger Prüfung und deutschen Fehlermeldungen.
- Bericht mit Quellen und Checkliste: `docs/phase0.md`.

Offen vor der Freigabe:

- Live-Lauf mit System-User-Token gegen einen Testkunden (Checkliste in `docs/phase0.md` Abschnitt 7).
- Klären, ob App Review und Business Verification nötig sind. Falls ja, sofort beantragen.
- Echter CSV-Export eines Testkunden zum Abgleich der Spaltennamen.
- Ziel-Event und Ziel-CPA je Testkunde (Plan Abschnitt 12).

Nächster Schritt nach Freigabe: Phase 1, Regel-Engine und Wochenbericht.

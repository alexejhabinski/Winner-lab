# Winner Lab: Bauplan für Claude Code

Stand: 13.12.2026 · Auftraggeber: Alexej Habinski (SkyVisory, TVC Management GmbH) · Arbeitstitel: Winner Lab

## 1. Ziel

SkyVisory-Kunden sehen jede Woche, welche Meta-Ads sie stoppen, skalieren, weiterentwickeln oder weiter testen sollen, jeweils mit einem Satz Begründung nach den SkyVisory-Regeln. Nebenbei entsteht eine Bibliothek ihrer Gewinner-Ads mit Learnings, und jeder erreichte Meta-Meilenstein wird sichtbar gefeiert.

Erfolg heißt: Kunden kommen schneller durch die Meta-Meilensteine (1st Iteration, 2nd Iteration, 1st Profitable Ad, 200€/Day Profitable Week), Coaches sparen Vorbereitungszeit, und Kunden lernen die Methodik, indem sie die Regeln jede Woche angewendet sehen.

## 2. Warum gerade diese Anwendung (Belege aus Calls)

- Helmit Roadmap Review, 10.12.2026: mehrere Ads waren zuerst profitabel und verloren nach begrenztem Spend deutlich an Effizienz; Creative-Output soll von 10 auf 20 pro Woche steigen; Hit-Rates sollen ausgewertet werden.
- Rocket Tutor Creative Workshop, 10.12.2026: Hook Rate von 28 % auf 9 % gefallen; bestehende Kill-Regeln: Review nach 3x Ziel-CPA, null Käufe oder wöchentliche Verschlechterung.
- Irene x Alexej (Edurino), 11.12.2026: Winner-Learnings sollen in eine Wissensdatenbank, Creative-Forecasting über historische Daten, New-Customer-Rate und Win-Rates.
- Office Hour Brandon, 10.12.2026: gute Ads halten etwa zwei Wochen; 40 bis 50 % der Creatives neu, der Rest Iterationen aus Gewinnern; Competitor-Tracker mit Filter mindestens 14 Tage Laufzeit und über 50.000 Reichweite.
- Hiring & Strategy Q&A, 10.12.2026: ein Kunde hat Dead-Ads-Tooling selbst nachgebaut und bevorzugt flexible Prozesse und KI-Anbindungen statt kurzlebiger Software.
- Offboarding Inne, 30.09.2026: das Growth Cockpit fand der Kunde inhaltlich stark, es war aber eine Zusatzaufgabe, weil niemand im Team es pflegte.
- Asana "Client Overview 2.0": die Meilensteine im Board beziehen sich auf Meta und messen genau Iterationen und profitable Ads.

## 3. Produktprinzipien

- **Entscheidungen statt Dashboard.** Die Hauptansicht ist eine Liste: Stoppen, Skalieren, Iterieren, Weiter testen. Jede Zeile hat einen Satz Begründung in einfacher Sprache.
- **Nur lesen.** Die App liest Meta-Daten und schreibt nie in ein Ad Account. Der Kunde setzt selbst um, SkyVisory coacht.
- **Ersetzt Arbeit, statt neue zu schaffen.** Die Wochenansicht ist die Agenda für das Weekly mit dem Coach, und die App liefert die Meta-Zahlen für das Growth Cockpit.
- **Regeln sind sichtbar.** Jede Entscheidung zeigt, welche Regel gegriffen hat. Regeln sind pro Kunde einstellbar.
- **Meilensteine werden gefeiert.** Erreicht ein Kunde einen Meilenstein, zeigt die App einen Moment dafür und postet optional in Slack.

## 4. Nicht-Ziele für v1

- Kein Anlegen oder Ändern von Kampagnen, kein Budget-Autopilot.
- Nur Meta. Das Datenmodell bleibt kanalneutral, Google und TikTok kommen später.
- Kein Billing, kein Self-Signup. Zugang nur per Einladung.
- Kein Competitor Radar in v1 (erst Phase 5, nach erfolgreichem Test).

## 5. Rollen

| Rolle | Wer | Darf |
|---|---|---|
| Kunde | Gründer oder Channel-Owner beim Kunden | eigenen Workspace sehen, Ads taggen, Learnings schreiben, Iterationen annehmen oder verwerfen |
| Coach | SkyVisory-Coach | alle zugewiesenen Workspaces sehen, Regeln pro Kunde einstellen |
| Admin | Alexej, Julian Schaller | alles, inklusive Workspaces anlegen und Einladungen |

## 6. Kernfunktionen v1

### 6.1 Meta-Anbindung

- Tägliche Synchronisation der Insights auf Ad-Ebene (letzte 30 Tage beim ersten Lauf, danach die letzten 3 Tage neu, wegen nachträglicher Attribution).
- Pro Ad: Name, Status, Creative-Vorschau (Thumbnail), Kampagne, Ad Set, Startdatum.
- Pro Tag und Ad: Spend, Impressions, Reach, 3-Sekunden-Views, ThruPlays, Outbound Clicks, Conversions für den Ziel-Event des Kunden (Purchase, Lead, Trial, Install oder Custom Conversion), Conversion Value falls vorhanden.
- Kennzahlen: Hook Rate = 3-Sekunden-Views / Impressions; Hold Rate = ThruPlays / 3-Sekunden-Views; CTR = Outbound Clicks / Impressions; CPA = Spend / Conversions.
- Die genauen API-Feldnamen und die Graph-API-Version legst du in Phase 0 anhand der aktuellen Meta-Dokumentation fest. Nichts aus dem Gedächtnis annehmen.
- Fallback, falls der API-Zugang in Phase 0 scheitert: CSV-Import eines Ads-Manager-Exports auf Anzeigenebene mit fest definierten Spalten.

### 6.2 Regel-Engine

Reine Funktionen ohne I/O: Eingabe sind Tagesmetriken plus Regelset, Ausgabe ist pro Ad ein Status mit Begründung und der Regel, die gegriffen hat. Startwerte (pro Kunde änderbar):

| Regel | Startwert | Herkunft |
|---|---|---|
| Testbudget je Ad | bis 3x Ziel-CPA Spend | Rocket Tutor Creative Workshop 10.12.2026; Office Hour 11.12.2026 (Tests bis ca. 120 € bei 40 € Ziel) |
| Stoppen: kein Ergebnis | 3x Ziel-CPA Spend ohne Conversion | Rocket Tutor Creative Workshop 10.12.2026 |
| Stoppen: zu teuer | CPA über 2x Ziel-CPA nach vollem Testbudget | abgeleitet aus Office Hour 11.12.2026 (Abschalten bei 80 bis 90 € Cost per Purchase); mit Coaches bestätigen |
| Stoppen: Verschlechterung | CPA der Woche über Ziel und schlechter als in der Vorwoche | Rocket Tutor Creative Workshop 10.12.2026 |
| Gewinner | mindestens 3 Conversions bei CPA höchstens Ziel-CPA | Office Hour 11.12.2026 (drei Purchases gelten als stark) |
| Skalieren | 7 Tage in Folge CPA höchstens Ziel-CPA | Hiring & Strategy Q&A 10.12.2026; Office Hour 11.12.2026 (Scaling über 7 Tage bewerten) |
| Ermüdung | Laufzeit über 14 Tage und Hook Rate oder CTR der letzten 7 Tage mindestens 30 % unter dem eigenen Bestwert | 14 Tage: Office Hour Brandon 10.12.2026; 30 %: Annahme, im Test prüfen |
| Kreativmix | Ziel 40 bis 50 % neue Konzepte, Rest Iterationen | Office Hour Brandon 10.12.2026 |

Statuswerte: `testing`, `kill`, `winner`, `scale`, `fatigue`, `iterate` (Gewinner mit Ermüdungssignal), `insufficient_data`.

### 6.3 Wochenansicht (Decision Board)

- Vier Spalten: Stoppen, Skalieren, Iterieren, Weiter testen. Jede Karte: Thumbnail, Ad-Name, 3 Kennzahlen, ein Satz Begründung, Regel als kleines Label.
- Oben eine Zeile: Spend der Woche, Conversions, CPA gegen Ziel, Anteil neuer Konzepte gegen Ziel.
- Haken "im Weekly besprochen" pro Karte, damit Coach und Kunde den Stand teilen.

### 6.4 Gewinner-Bibliothek

- Jede Ad mit Status `winner` landet automatisch hier.
- Tags: Angle, Hook-Typ, Format (Video, Static, Carousel), Creator, Parent-Ad (wenn Iteration). Tags setzt der Kunde oder Coach; optional Vorschlag durch Claude.
- Freitextfeld "Warum hat es funktioniert?" (Learning).
- Auswertung: Hit-Rate je Angle, Format und Creator (Gewinner geteilt durch getestete Ads mit vollem Testbudget).

### 6.5 Iterations-Backlog

- Pro Gewinner schlägt Claude 3 Iterationen vor: neue Hook, neues Format oder neuer Creator, neuer Angle. Grundlage sind Ad-Text, Tags und Learning.
- Kunde markiert jede Idee als übernommen oder verworfen. Übernommene Ideen erscheinen als Aufgabe mit Fälligkeit.
- KI-Texte sind als Vorschlag gekennzeichnet und werden nie automatisch verschickt.

### 6.6 Meilensteine

Automatische Erkennung, Definitionen aus Asana "Client Overview 2.0":

| Meilenstein | Erkannt, wenn |
|---|---|
| 1st Lead | erste Conversion für den Ziel-Event |
| 1st Iteration live | erste Ad mit Parent-Ad hat Spend über 0 |
| 2nd Iteration live | zweite Ad mit Parent-Ad hat Spend über 0 |
| 1st Profitable Ad | erste Ad erreicht Status `winner` |
| 200€/Day Profitable Week | 7 Tage in Folge mindestens 200 € Meta-Spend pro Tag und CPA im Performance Goal |

Beim Erreichen: Feier-Moment in der App (einmalig) und optional Slack-Post über Webhook des Kunden. Coaches sehen die Meilensteine ihrer Kunden, damit sie die Karte in Asana verschieben können (die App verschiebt nichts in Asana).

### 6.7 Wochen-Digest

- Wöchentlich per Slack-Webhook und E-Mail: die 3 wichtigsten Entscheidungen, neue Gewinner, erreichte Meilensteine, Anteil neuer Konzepte.
- Block "Für dein Growth Cockpit" zum Kopieren: Spend, Conversions, CPA, Anzahl neuer Ads, Anzahl Gewinner der Woche.
- Versandtag pro Kunde einstellbar.

## 7. Tech-Stack

- Next.js (App Router), TypeScript, Tailwind, shadcn/ui.
- Supabase: Postgres, Auth mit Magic Link, Row Level Security pro Workspace, Region Frankfurt.
- Hosting auf Vercel, Region Frankfurt (fra1), Vercel Cron für Sync und Wochenlauf.
- Meta Marketing API, nur lesend (ads_read).
- Anthropic API für Iterationsvorschläge und Begründungstexte, Modell `claude-sonnet-5-5`.
- Slack Incoming Webhooks pro Kunde.
- Tests: Vitest für die Engine, Playwright für einen Smoke-Test der Hauptansicht.

Struktur:

```
/apps/web            Next.js App
/packages/engine     Regel-Engine, reine Funktionen, keine I/O
/packages/meta       Meta-Client und CSV-Import
/supabase            Migrationen, RLS-Policies, Seed
/docs                phase0.md, progress.md, rules.md
```

## 8. Datenmodell

| Tabelle | Wichtige Felder |
|---|---|
| workspaces | id, name, slack_webhook_url (verschlüsselt), digest_weekday |
| memberships | user_id, workspace_id, role (client, coach, admin) |
| ad_accounts | id, workspace_id, meta_account_id, target_event, target_cpa, currency, access_mode (api, csv) |
| rule_sets | workspace_id, version, rules (JSON), updated_by, updated_at |
| ads | id, ad_account_id, meta_ad_id, name, status, thumbnail_url, started_at, parent_ad_id |
| ad_metrics_daily | ad_id, date, spend, impressions, reach, views_3s, thruplays, outbound_clicks, conversions, conversion_value |
| creative_tags | ad_id, angle, hook_type, format, creator |
| decisions | ad_id, week (ISO), status, reason, rule_key, discussed (bool) |
| winners | ad_id, learning, created_at |
| iteration_ideas | parent_ad_id, type, text, status (open, accepted, rejected), due_on |
| milestones | workspace_id, key, achieved_at, celebrated (bool) |
| digests_log | workspace_id, week, channel, sent_at, error |

## 9. Phasen und Abnahme

### Phase 0: Spike Meta-Zugang (höchstens 2 Tage)

- Hypothese prüfen: eine SkyVisory-eigene Meta-App mit System User im SkyVisory Business Manager liest über den bestehenden Partnerzugang die Insights eines Kunden-Ad-Accounts.
- Prüfen: welche Zugriffsstufe und App Review dafür nötig sind, welche Felder es in der aktuellen API-Version für 3-Sekunden-Views, ThruPlays, Outbound Clicks und Conversions je Event gibt, und die Rate Limits.
- Fallback bauen: CSV-Import eines Ads-Manager-Exports mit fester Spaltenvorlage.
- Abnahme: Skript zieht 30 Tage Ad-Level-Daten für 1 Testkunden und gibt sie als Tabelle aus, oder der CSV-Import liest eine Beispieldatei fehlerfrei. Ergebnis und Entscheidung (API oder CSV) stehen in `docs/phase0.md`.

### Phase 1: Engine und Wochenbericht ohne Oberfläche

- Regel-Engine mit Unit-Tests, mindestens 3 Testfälle je Regel inklusive Grenzwerte.
- Befehl `npm run report -- --account <id> --week <JJJJ-WW>` erzeugt einen Markdown-Bericht mit den vier Spalten und Begründungen.
- Abnahme: Für Testkunde 1 stimmen mindestens 8 von 10 Stichproben-Entscheidungen mit der Einschätzung des Coaches überein.

### Phase 2: Web-App MVP

- Login per Magic Link, Workspaces, Wochenansicht, Regel-Editor, Gewinner-Bibliothek mit Tags und Hit-Rate.
- Abnahme: eine Person beim Testkunden liest die Wochenentscheidungen ohne Erklärung in unter 5 Minuten.

### Phase 3: KI-Iterationen, Meilensteine, Digest

- Iterationsvorschläge, Meilenstein-Erkennung mit Feier-Moment, Slack- und E-Mail-Digest, Growth-Cockpit-Block.
- Abnahme: Digest kommt 3 Wochen in Folge pünktlich; erkannte Meilensteine stimmen bei den Testkunden mit dem Asana-Board "Client Overview 2.0" überein.

### Phase 4: Test mit 3 Kunden (SkyVisory-Produktprozess)

- Testphase 1: 1 Kunde, 1 Woche. Testphase 2: 2 Kunden, 2 Wochen. Ab dem 3. Testkunden wird nicht weiter iteriert.
- Vorschlag Testkunden: Helmit (Coach Haithem Khalfallah), Rocket Tutor (Coach Brandon), Edurino (Irene Klemm hat nach einer Winner-Wissensdatenbank gefragt).
- Go-Kriterien für den Rollout:
    - Die Wochenansicht wird in jedem Weekly der Testkunden genutzt.
    - Coach-Vorbereitung pro Weekly mindestens 15 Minuten kürzer (Selbstauskunft der Coaches).
    - Mindestens 2 von 3 Kunden antworten auf "Wie enttäuscht wärst du, wenn das wegfällt?" mit "sehr".
    - Kein Datenfehler, der zu einer falschen Stopp-Empfehlung geführt hat.
- Entscheidungen werden im Asana-Ticket dokumentiert. Alexej gibt den Rollout frei.

### Phase 5: nach dem Go (nicht Teil von v1)

- Competitor Radar über die Meta Ad Library (Filter aus Brandons Office Hour: mindestens 14 Tage Laufzeit, über 50.000 Reichweite, Top 20 je Brand).
- Direktes Schreiben der Wochenzahlen ins Growth-Cockpit-Sheet des Kunden.
- Coach-Übersicht über alle Kunden.
- Englische Oberfläche, Google Ads und TikTok.

## 10. Sicherheit und Datenschutz

- Hosting und Datenbank in der EU (Frankfurt).
- Zugriffstokens und Webhooks verschlüsselt speichern, nie loggen.
- Row Level Security pro Workspace, jede Abfrage geht über die Rolle des Nutzers.
- Nur lesende Meta-Rechte.
- Nur aggregierte Ad-Daten, keine personenbezogenen Daten von Endkunden.
- Auftragsverarbeitungsvertrag mit den Kunden vor dem Test klären (TVC Management GmbH als Auftragsverarbeiter).

## 11. Arbeitsweise für Claude Code

- Lies diesen Plan komplett und lege zuerst eine `CLAUDE.md` mit den Konventionen an.
- Arbeite strikt phasenweise. Nach jeder Phase: Tests grün, kurzer Bericht in `docs/progress.md`, dann auf Freigabe warten.
- Prüfe Meta- und Anthropic-API-Details in der aktuellen Dokumentation, bevor du sie einbaust. Frag nach, statt zu raten.
- Keine Secrets im Repo, nur `.env.example`.
- Oberflächentexte auf Deutsch, Du-Form, i18n-fähig angelegt.
- Keine Em-Dashes (Unicode U+2014) in Oberflächentexten, Doku und Commit-Messages.
- Kleine Commits im Conventional-Commits-Format.

## 12. Vor dem Start klären

- Bleibt Meta der Kernkanal im Signature Offer 2027? Davon hängt das Go nach Phase 0 ab.
- Ziel-Event und Ziel-CPA je Testkunde.
- Accounts und Kosten für Vercel, Supabase und Anthropic API laufen über die TVC Management GmbH.
- Finaler Name.

## 13. Zeitplan und Owner (Vorschlag)

| Bis | Was | Owner |
|---|---|---|
| Mi 16.12.2026 | Ticket im Asana-Board "Client Product/Process Dev" anlegen, Product Owner benennen | Alexej |
| Fr 08.01.2027 | Phase 0 und 1 (Meta-Zugang über Partnerzugang einrichten, Engine, Wochenbericht) | Julian Schaller mit Claude Code |
| Mitte Januar 2027 | Go oder No-Go, zusammen mit der Entscheidung zum Meta-Fokus | Alexej |
| Fr 22.01.2027 | Phase 2 und 3 | Julian Schaller mit Claude Code |
| 25.01. bis 12.02.2027 | Testphasen 1 und 2 | Julian Schaller mit den Coaches |
| Mo 15.02.2027 | Rollout-Freigabe | Alexej |

Alexejs Zeitbudget bis zur Freigabe: höchstens 3 Stunden (Ticket, Go oder No-Go, asynchrone Reviews am Mittwoch, Freigabe).

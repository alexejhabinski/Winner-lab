# Regeln der Engine

Stand: Phase 1, 13.12.2026. Quelle der Startwerte ist `docs/plan.md` Abschnitt 6.2. Code: `packages/engine/src/rules.ts` (Startwerte, Prüfung), `checks.ts` (einzelne Regeln), `evaluate.ts` (Reihenfolge, Wochenzusammenfassung), Texte in `src/i18n/de.ts`.

## 1. Begriffe

| Begriff | Bedeutung in der Engine |
|---|---|
| Ziel-CPA | Pro Kunde gesetzt (`rules.targetCpa`), in Kontowährung. Pflichtfeld. |
| Woche | ISO-Kalenderwoche, Montag bis Sonntag, Daten in der Zeitzone des Ad Accounts. `2026-W50` = 07.12. bis 13.12.2026. |
| Bewertungstag | Sonntag der Woche. Tage danach ignoriert die Engine, damit ein Bericht für eine alte Woche immer gleich aussieht. |
| Gesamt | Summe über die ganze verfügbare Historie einer Ad bis zum Bewertungstag. Die API lädt dafür 90 Tage, ein CSV-Export enthält, was exportiert wurde. |
| Testbudget | `testBudgetMultiplier` x Ziel-CPA, Start 3x (bei 40 € Ziel also 120 €). |
| Hook Rate | 3-Sekunden-Views geteilt durch Impressionen. Nur bei Videos, also Ads mit mindestens einem 3-Sekunden-View. |
| CTR | Outbound Clicks geteilt durch Impressionen. |
| Aktive Ad | Ad mit Spend in der bewerteten Woche. Nur aktive Ads bekommen eine Entscheidung. |

Geld rechnet die Engine in ganzen Cent. CPA-Grenzen werden ohne Division geprüft (Spend höchstens Grenze mal Conversions). So landen Werte genau auf der Grenze immer auf derselben Seite.

## 2. Regeln und Startwerte

| Regel (Label im Bericht) | Bedingung in der Engine | Startwert | Feld im Regelset | Herkunft |
|---|---|---|---|---|
| Testbudget | Gesamt-Spend unter dem Testbudget: Ad bleibt im Test. | 3x Ziel-CPA | `testBudgetMultiplier` | Plan 6.2 |
| Kein Ergebnis | Gesamt-Spend **mindestens** 3x Ziel-CPA und 0 Conversions. | 3x | `killNoResultMultiplier` | Plan 6.2 |
| Zu teuer | Testbudget voll ausgegeben **und** Gesamt-CPA **über** 2x Ziel-CPA. Genau 2x ist noch nicht zu teuer. | 2x | `killExpensiveMultiplier` | Plan 6.2, mit Coaches bestätigen |
| Verschlechterung | Testbudget voll, Wochen-Spend mindestens 1x Ziel-CPA, Ad lief auch in der Vorwoche, Wochen-CPA **über** Ziel **und** schlechter als in der Vorwoche. Eine Woche ohne Conversion zählt als unendlich teuer. | 1x Ziel-CPA Wochen-Spend | `deteriorationMinWeekSpendMultiplier` | Plan 6.2, Mindest-Spend ist Annahme A1 |
| Gewinner | Gesamt **mindestens** 3 Conversions und Gesamt-CPA **höchstens** Ziel-CPA. | 3 | `winnerMinConversions` | Plan 6.2 |
| Im Ziel (Skalieren) | Gewinner, an jedem der letzten 7 Tage Spend, CPA dieser 7 Tage zusammen **höchstens** Ziel-CPA. | 7 Tage, Modus `aggregate` | `scaleConsecutiveDays`, `scaleMode` | Plan 6.2, Modus ist Annahme A2 |
| Ermüdung | Laufzeit **über** 14 Tage (ab erstem Spend-Tag). Hook Rate oder CTR der letzten 7 Tage **mindestens** 30 % unter dem eigenen Bestwert eines 7-Tage-Fensters. Fenster unter 1.000 Impressionen zählen nicht. | 14 Tage, 7 Tage, 30 %, 1.000 | `fatigueMinRuntimeDays`, `fatigueWindowDays`, `fatigueDropShare`, `fatigueMinWindowImpressions` | Plan 6.2, 30 % laut Plan Annahme, Impressionsgrenze ist Annahme A3 |
| Tracking prüfen | Das ganze Konto hat in den letzten 14 Tagen Spend, aber keine einzige Conversion. Dann wird keine Ad bewertet. | an, 14 Tage | `trackingGuard`, `trackingGuardDays` | Annahme A4 |

Bei Ermüdung nennt die Begründung die Kennzahl mit dem stärkeren Abfall. Bei Static-Ads gibt es nur die CTR.

## 3. Reihenfolge und Spalten

Die Engine prüft je Ad in dieser Reihenfolge. Die erste passende Regel entscheidet.

| Schritt | Fall | Status | Spalte |
|---|---|---|---|
| 1 | Tracking-Schutz greift | `insufficient_data` | Nicht bewertet |
| 2 | Kein Ergebnis | `kill` | Stoppen |
| 3 | Zu teuer | `kill` | Stoppen |
| 4 | Verschlechterung (auch bei früheren Gewinnern, siehe A5) | `kill` | Stoppen |
| 5 | Gewinner mit Ermüdung | `iterate` | Iterieren |
| 6 | Gewinner und 7 Tage im Ziel | `scale` | Skalieren |
| 7 | Gewinner ohne 7 Tage im Ziel | `winner` | Weiter testen (A7) |
| 8 | Ermüdung ohne Gewinner | `fatigue` | Stoppen (A6) |
| 9 | Testbudget noch nicht voll | `testing` | Weiter testen |
| 10 | Testbudget voll, CPA zwischen Ziel und Stopp-Grenze oder unter 3 Conversions | `testing` | Weiter testen (A8) |

Die Stopp-Regeln kommen vor den Gewinner-Regeln. Eine Ad, die gesamt noch ein Gewinner ist, aber in dieser Woche deutlich teurer wurde, landet deshalb in Stoppen. Die Begründung sagt dann, dass sie ein Gewinner war, und schlägt Iterationen vor.

## 4. Kreativmix

- Neue Ads der Woche: erster Spend-Tag liegt in der bewerteten Woche.
- Iteration: Ad mit eingetragener Parent-Ad (`parents` in der Konto-Konfiguration). Alle anderen neuen Ads zählen als neues Konzept.
- Ziel: 40 bis 50 % neue Konzepte (`newConceptShareMin`, `newConceptShareMax`), Plan 6.2.
- Fehlt `parents` in der Konfiguration, zeigt der Bericht den Mix als "unbekannt" und einen Hinweis. Ein leeres Objekt `{}` bedeutet: keine Iterationen.
- Meta liefert über die API ein Feld für die Quell-Ad einer duplizierten Ad. Ob ein Duplikat immer eine Iteration ist, ist offen (A9). Deshalb nutzt die Engine es noch nicht.

## 5. Regeln pro Kunde anpassen

Jeder Kunde hat eine Datei `config/accounts/<id>.json` (nicht im Repo, Muster in `config/accounts/example.json`). Unter `rules` steht mindestens `targetCpa`. Jeder Startwert aus Abschnitt 2 lässt sich dort überschreiben, zum Beispiel:

```json
{
  "name": "Kunde GmbH",
  "targetEventLabel": "Leads",
  "rules": { "targetCpa": 25, "killExpensiveMultiplier": 2.5, "scaleMode": "daily" },
  "parents": { "120230000000000007": "120230000000000001" }
}
```

Ungültige Werte (negativ, Anteil über 100 %, Minimum über Maximum, falscher Typ) lehnt `resolveRules` mit Code und Feld ab. Der Bericht startet dann nicht.

## 6. Annahmen zur Bestätigung durch die Coaches

Diese Punkte stehen nicht oder nicht eindeutig im Plan. Sie sind im Code mit `UNVERIFIZIERT:` markiert (`packages/engine/src/rules.ts` und `evaluate.ts`, A9 und A10 in `packages/report`). Dazu kommt der Wert 30 % bei Ermüdung, den der Plan selbst als Annahme führt.

| Nr. | Annahme | Frage an die Coaches |
|---|---|---|
| A1 | Verschlechterung greift erst ab 1x Ziel-CPA Spend in der Woche. | Ab welchem Wochen-Spend ist ein Wochen-CPA aussagekräftig? |
| A2 | "7 Tage in Folge im Ziel" heißt: an allen 7 Tagen Spend und der CPA der 7 Tage zusammen im Ziel (`aggregate`). Alternative `daily`: jeder einzelne Tag im Ziel, Tage ohne Conversion fallen dann durch. | Welche Lesart ist gemeint? |
| A3 | Ermüdungs-Fenster mit unter 1.000 Impressionen zählen nicht, weder als Bestwert noch als aktuelles Fenster. | Passt die Grenze? |
| A4 | Hat das ganze Konto 14 Tage Spend ohne Conversion, bewertet die Engine nichts und meldet "Tracking prüfen". | Gewünscht, und passt der Zeitraum? |
| A5 | Ein früherer Gewinner mit Verschlechterung landet in Stoppen, mit dem Vorschlag, Iterationen zu testen. | Oder lieber Iterieren? |
| A6 | Ermüdung bei einer Ad, die nie Gewinner war, landet in Stoppen. | Einverstanden? |
| A7 | Gewinner ohne 7 Tage im Ziel landen in "Weiter testen" mit dem Hinweis, ab 7 Tagen zu skalieren. | Einverstanden? |
| A8 | Nach vollem Testbudget mit CPA zwischen 1x und 2x Ziel (oder unter 3 Conversions) bleibt die Ad im Test. Sie wird erst durch "Zu teuer" oder "Verschlechterung" gestoppt. | Wie lange darf so eine Ad weiterlaufen? |
| A9 | Duplizierte Ads werden nicht automatisch als Iteration gezählt. | Sollen Duplikate standardmäßig als Iteration gelten? |
| A10 | "Gesamt" heißt: verfügbare Historie, bei der API die letzten 90 Tage. | Reicht das, oder ab Start der Ad? |

## 7. Ablauf der Abnahme (8 von 10)

1. Für Testkunde 1 Ziel-Event und Ziel-CPA festlegen und `config/accounts/<id>.json` anlegen.
2. Daten holen: per API (`npm run report -- --account <id> --week <JJJJ-WW>`) oder per CSV-Export mit `--csv <datei>`.
3. Bericht mit Stichprobe erzeugen: zusätzlich `--sample 10 --out reports/<id>-<JJJJ-WW>.md`. Die Stichprobe ist je Woche fest und verteilt sich reihum auf die Spalten.
4. Der Coach trägt je Zeile "ja" oder "nein" und bei "nein" seine Einschätzung ein.
5. Bestanden bei mindestens 8 von 10 "ja". Abweichungen landen als Regeländerung oder als bestätigte Annahme in dieser Datei.

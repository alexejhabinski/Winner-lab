# Phase 0: Spike Meta-Zugang

Stand: 13.12.2026 · Status: Code fertig und getestet, Live-Lauf gegen einen Kunden-Account steht noch aus.

## Ergebnis in Kürze

| Abnahmekriterium (Plan 9) | Stand |
|---|---|
| Skript zieht 30 Tage Ad-Level-Daten für 1 Testkunden und gibt sie als Tabelle aus | Skript fertig (`npm run spike:meta`) und gegen simulierte Meta-Antworten durchgelaufen. Der echte Lauf fehlt: Es gibt noch keine SkyVisory-Meta-App und kein System-User-Token, und `graph.facebook.com` ist aus der Build-Umgebung nicht erreichbar. |
| oder: CSV-Import liest eine Beispieldatei fehlerfrei | **Erfüllt** mit synthetischen Beispieldateien (Englisch: 4 Ads, 103 Ad-Tage; Deutsch: 20 Ad-Tage). Mit einem echten Export eines Testkunden noch nicht geprüft. |

**Vorläufige Entscheidung:** Ziel ist die API, der CSV-Import bleibt als Fallback im Produkt. Die endgültige Entscheidung fällt nach dem Live-Lauf aus der Checkliste unten. Kriterium: Wenn der System User die Insights eines Kunden-Accounts lesen kann (sofort oder nach App Review vor Beginn der Testphase am 25.01.2027), dann API. Sonst starten die Testkunden mit CSV.

**Größtes Risiko:** Für Ad Accounts, die anderen Businesses gehören, verlangt Meta laut Doku Advanced Access für `ads_read`. Dafür braucht es App Review und Business Verification. Das kann dauern und sollte sofort gestartet werden, unabhängig vom Rest.

## 1. Hypothese Partnerzugang

Hypothese: Eine SkyVisory-eigene Meta-App mit System User im SkyVisory Business Manager liest über den bestehenden Partnerzugang die Insights eines Kunden-Ad-Accounts.

Beobachtung vom 13.12.2026 über den Meta-Ads-Connector (läuft mit Alexejs persönlichem Nutzer, nicht mit einem System User): Die Ad Accounts aller drei vorgeschlagenen Testkunden sind sichtbar, aktiv und abfragbar.

| Testkunde | Ad Account | ID | Eigentümer-Business |
|---|---|---|---|
| Helmit | Helmit Ad Account | 774844438219258 | Helmit |
| Rocket Tutor | Meta_Pixel_CONVERSIONS | 434322183007569 | Rocket Tutor |
| Edurino | Edurino GmbH | 464210611568612 | Edurino GmbH |

Das zeigt nur, dass der Partnerzugang auf Nutzerebene besteht. Offen bleibt, ob ein System User diese Accounts zugewiesen bekommen kann und ob die App dafür Advanced Access braucht. Bei Rocket Tutor ist zu prüfen, ob "Meta_Pixel_CONVERSIONS" der Account mit den laufenden Ads ist.

## 2. Zugriffsstufe und App Review

Die Seiten auf developers.facebook.com waren aus der Build-Umgebung nicht abrufbar. Die folgenden Punkte stammen aus Suchergebnissen zu Meta-Seiten und müssen im App Dashboard bestätigt werden.

- Wer Ad Accounts anderer Businesses verwaltet oder ausliest, braucht Advanced Access für `ads_read`, beantragt per App Review je Berechtigung. Nur `ads_read` beantragen, unnötige Berechtigungen sind ein häufiger Ablehnungsgrund. Quelle: [Marketing API Authorization](https://developers.facebook.com/docs/marketing-api/get-started/authorization), [Access and Authentication](https://developers.facebook.com/docs/marketing-api/access/)
- Business Verification ist für jede Anfrage nach Advanced Access Pflicht. Quelle: wie oben
- Für das Feature "Ads Management Standard Access" nennt Meta Mindestwerte für API-Calls und Fehlerquote. Die Zahlen widersprechen sich je nach Seite (ältere Angabe 1.500 Calls in 15 bzw. 30 Tagen, neuere 500 Calls in 15 Tagen bei unter 15 % Fehlerquote). Die aktuellen Werte zeigt das App Dashboard. Quelle: [Blog: Update to Ads Management Standard Access](https://developers.meta.com/blog/updates-to-ads-management-standard-access-feature/), [Ads Management Standard Access](https://developers.secure.facebook.com/docs/features-reference/ads-management-standard-access)
- Die Zugriffsstufe bestimmt Rate Limits und die Zahl der System User. Die App muss für Standard Access im Live-Modus sein.
- UNVERIFIZIERT: ob eine App im Development-Modus oder ohne Advanced Access Partner-Accounts lesen kann. Das klärt der Live-Lauf am schnellsten (Fehlermeldung und Code notieren).

## 3. API-Version

**v27.0.** Quellen, beide direkt von Meta:

- npm-Paket `facebook-nodejs-business-sdk` 27.0.0 vom 19.11.2026: `FacebookAdsApi.VERSION` liefert `v27.0`.
- Repository `facebook/facebook-business-sdk-codegen`, Ordner `api_specs/specs`, Stand 11.12.2026. Daraus ist das SDK generiert.

Die Version ist über `META_API_VERSION` einstellbar, Standard ist `v27.0` (`packages/meta/src/fields.ts`).

## 4. Felder

Abgleich gegen die API-Spezifikation (`AdsInsights.json`, `Ad.json`, `AdCreative.json`) und als Gegenprobe gegen den Feldkatalog des Meta-Ads-Connectors.

| Bedarf | API-Feld | Status |
|---|---|---|
| Spend | `spend` (String) | bestätigt |
| Impressions | `impressions` (String) | bestätigt |
| Reach | `reach` (String) | bestätigt. Tages-Reach ist nicht addierbar, nie über eine Woche summieren. |
| 3-Sekunden-Views | Eintrag in `actions` mit `action_type` = `video_view` | **UNVERIFIZIERT.** Es gibt in v27.0 kein eigenes Feld (`video_3_sec_watched_actions` fehlt in der Spezifikation). Die Zuordnung zu `video_view` steht nur in Doku von Drittanbietern ([Fivetran](https://fivetran.com/docs/connectors/applications/facebook-ads/troubleshooting/three-second-views)). Der Meta-Ads-Connector führt "3-second video plays" nur bis Ad-Set-Ebene. Der Spike prüft, ob der Wert auf Ad-Ebene ankommt. |
| ThruPlays | `video_thruplay_watched_actions` | bestätigt (Spezifikation und Connector, Ad-Ebene) |
| Outbound Clicks | `outbound_clicks` | bestätigt (Spezifikation und Connector, Ad-Ebene). Der Client summiert alle Einträge der Liste, unabhängig vom Label. |
| Conversions Purchase | `actions` mit `omni_purchase`, Wert in `action_values` | bestätigt über Connector ("Purchases", Alias `actions:omni_purchase`) |
| Conversions Lead | `actions` mit `lead` | bestätigt über Connector ("Leads", Alias `actions:lead`) |
| Trial, Install, Custom Conversion | `action_type` je Kunde | UNVERIFIZIERT. Der Spike listet alle `action_type`-Werte mit Summen. Daraus wird pro Kunde der Ziel-Event gewählt und mit der Spalte im Werbeanzeigenmanager abgeglichen. |
| Ad-Stammdaten | `id`, `name`, `effective_status`, `created_time`, `source_ad_id`, `campaign{name}`, `adset{name}`, `creative{thumbnail_url}` | bestätigt |

Parameter für Tageswerte: `level=ad`, `time_increment=1`, `date_preset` (z. B. `last_30d`, `last_3d`) oder `time_range` als JSON, `limit`, Paging über `paging.next`.

Attribution: Laut Meta-Changelog (Blog vom 16.10.2025, gültig ab 12.01.2026) liefern die Fenster `7d_view` und `28d_view` keine Daten mehr, und `use_unified_attribution_setting` sowie `action_report_time` werden ignoriert, die Antworten folgen den Einstellungen im Werbeanzeigenmanager. Quelle: [Ads Insights API metric availability updates](https://developers.facebook.com/blog/post/2025/10/16/ads-insights-api-metric-availability-updates/), [2025 Out-of-cycle changes](https://developers.facebook.com/docs/marketing-api/out-of-cycle-changes/occ-2025). Deshalb sendet der Client keine Attributionsparameter. Ergebnis: Die Zahlen sollen denen im Werbeanzeigenmanager entsprechen. Das prüft der Live-Lauf.

## 5. Rate Limits

Quelle: Suchergebnisse zu [Marketing API Rate Limiting](https://developers.facebook.com/docs/marketing-api/overview/rate-limiting) und [Insights Best Practices](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/best-practices). Exakte Kontingente noch nicht bestätigt.

- Business Use Case (BUC) Rate Limits gelten pro Ad Account und Use Case. Insights fallen unter den Use Case für Ads Insights. Header `X-Business-Use-Case-Usage` mit `call_count`, `total_cputime`, `total_time` und `estimated_time_to_regain_access`.
- Für Insights gibt es zusätzlich einen eigenen Throttle-Header mit `app_id_util_pct`, `acc_id_util_pct` und `ads_api_access_tier`, außerdem `x-ad-account-usage`.
- Fehlercodes bei Drosselung: 4, 17, 80000 (Ads Insights), 80003, 80004, 80014 und weitere.
- Das Kontingent hängt von der Zugriffsstufe ab (Development oder Standard).

Umsetzung im Client: Alle Header mit "usage" oder "throttle" im Namen werden erfasst und vom Spike ausgegeben. Bei Drosselungscodes, `is_transient` oder HTTP 5xx wartet der Client exponentiell (2, 4, 8, 16, 32 Sekunden plus Zufall) und bricht nach 5 Wiederholungen ab. Andere Fehler (z. B. fehlende Berechtigung) werden nicht wiederholt.

Erwartete Last: 1 Sync pro Account und Tag mit `last_3d` sind wenige Requests. Der Erstlauf über 30 Tage liefert Ads mal Tage Zeilen, bei `limit=500` also wenige Seiten. Asynchrone Report-Jobs sind nicht eingebaut und kommen nur, wenn der Live-Lauf Timeouts zeigt.

## 6. CSV-Fallback

Ablauf für den Kunden: Im Werbeanzeigenmanager einen Bericht auf Anzeigenebene speichern, nach Tag aufschlüsseln, die Spalten unten auswählen und als CSV exportieren. Keine weiteren Aufschlüsselungen (z. B. Platzierung), sonst entstehen doppelte Zeilen.

| Spalte (kanonisch) | Englischer Export | Deutscher Export | Pflicht |
|---|---|---|---|
| ad_id | Ad ID | Anzeigen-ID | ja |
| ad_name | Ad name | Anzeigenname | ja |
| date | Day (sonst Reporting starts) | Tag (sonst Berichtsbeginn) | ja |
| spend | Amount spent (EUR) | Ausgegebener Betrag (EUR) | ja |
| impressions | Impressions | Impressionen | ja |
| reach | Reach | Reichweite | ja |
| views_3s | 3-second video plays | 3-Sekunden-Video-Wiedergaben | ja |
| thruplays | ThruPlays | ThruPlays | ja |
| outbound_clicks | Outbound clicks | Ausgehende Klicks | ja |
| conversions | Spalte des Ziel-Events, z. B. Purchases, Leads | z. B. Käufe, Leads | ja, Name pro Account einstellbar |
| conversion_value | z. B. Purchases conversion value | z. B. Conversion-Wert für Käufe | nein |
| campaign_name, adset_name | Campaign name, Ad set name | Kampagnenname, Anzeigengruppenname | nein |

UNVERIFIZIERT: Die genauen Spaltennamen im englischen und deutschen Export. Sie müssen mit einem echten Export abgeglichen werden. Neue Namen kommen in `COLUMN_ALIASES` in `packages/meta/src/csv.ts`.

Eigene Vorlage mit den kanonischen Spaltennamen: `packages/meta/templates/winner-lab-vorlage.csv`.

Prüfregeln, damit nie still falsche Zahlen entstehen:

- Trennzeichen (Komma, Semikolon, Tab) und Dezimalzeichen (Punkt oder Komma) werden erkannt. Gemischte Dezimalzeichen sind ein Fehler.
- Zählspalten (Impressionen, Reichweite, Views, ThruPlays, Klicks) müssen ganze Zahlen sein. Tausendertrennzeichen sind ein Fehler, keine Vermutung.
- Datum als `2026-12-01` oder `01.12.2026`, ungültige Daten sind ein Fehler mit Zeilennummer.
- Zeilen ohne Anzeigen-ID (Summenzeilen) werden mit Hinweis übersprungen.
- Doppelte Kombination aus Anzeige und Tag ist ein Fehler.
- Leere Zellen zählen als 0, ein leerer Conversion-Wert als "kein Wert".
- Alle Meldungen auf Deutsch in Du-Form über `packages/meta/src/i18n/de.ts`.

## 7. Checkliste für den Live-Lauf (Julian)

1. Im SkyVisory Business Manager eine Meta-App vom Typ Business anlegen und mit dem Business verknüpfen. Nur `ads_read` aktivieren.
2. Business Verification für SkyVisory bzw. die TVC Management GmbH prüfen oder starten.
3. System User anlegen, die drei Kunden-Accounts aus Abschnitt 1 mit reinem Leserecht zuweisen, Token mit nur `ads_read` erzeugen.
4. `.env` aus `.env.example` füllen, dann:
   `npm run spike:meta -- --account act_774844438219258 --conversion purchase --out data/helmit.json`
5. Ergebnis hier eintragen:
   - Zugriff ok oder Fehlermeldung mit Code und `fbtrace_id`
   - "3s-Views (video_view) auf Ad-Ebene gefunden": ja oder nein
   - Für 3 Ads Spend, Conversions und 3-Sekunden-Views mit dem Werbeanzeigenmanager vergleichen (gleicher Zeitraum, gleiche Attribution)
   - Anzahl Requests, Dauer, Usage-Header
   - Welcher `action_type` ist der Ziel-Event je Testkunde
6. Wenn der Zugriff an fehlender Berechtigung scheitert: App Review für Advanced Access auf `ads_read` sofort beantragen und die Testkunden vorerst per CSV anbinden.
7. Von einem Testkunden einen echten CSV-Export holen, `npm run import:csv -- --file <datei> --conversion-column "<Spalte>"` ausführen und fehlende Spaltennamen in `COLUMN_ALIASES` ergänzen.
8. Eine echte Insights-Antwort (ohne Token) als Fixture ablegen und die synthetischen Fixtures in `packages/meta/test/fixtures` damit ersetzen.

## 8. Hinweise für Phase 1

- Statics haben keine 3-Sekunden-Views. Die Hook Rate ist dort nicht definiert, die Ermüdungsregel muss dann allein auf die CTR schauen.
- Reach ist pro Tag nicht addierbar und für die Regeln nicht nötig.
- Für "Laufzeit über 14 Tage" besser den ersten Tag mit Spend über 0 nehmen als `created_time`.
- `source_ad_id` zeigt, von welcher Ad eine Ad kopiert wurde. Das ist ein Hinweis für die Parent-Ad, ersetzt aber nicht das Tag.
- UNVERIFIZIERT: ob `creative{thumbnail_url}` dauerhaft gültig ist. Falls die URLs ablaufen, in Phase 2 beim Sync neu holen oder speichern.

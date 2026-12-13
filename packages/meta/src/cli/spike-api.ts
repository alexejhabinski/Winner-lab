/**
 * Phase 0 spike: pulls 30 days of ad-level insights for one ad account via
 * the Meta Marketing API and prints them as a table.
 *
 *   npm run spike:meta -- --account act_123 [--conversion omni_purchase]
 *                         [--preset last_30d] [--out data/spike.json] [--rows 50]
 *
 * Needs META_ACCESS_TOKEN (system user token), optional META_APP_SECRET and
 * META_API_VERSION in .env. Read-only: only GET requests.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { MetaApiError, MetaClient, normalizeAccountId, redactSecrets, type DateWindow } from '../client';
import { CONVERSION_ACTION_TYPE_PRESETS, VIEWS_3S_ACTION_TYPE } from '../fields';
import { buildApiSnapshot, summarizeActionTypes } from '../normalize';
import { formatAdSummaryTable, formatDailyTable, formatTable } from '../table';
import { loadDotEnv, parseArgs, str } from './args';

async function main(): Promise<void> {
  loadDotEnv();
  const args = parseArgs(process.argv.slice(2));
  const account = str(args.account) ?? process.env.META_AD_ACCOUNT_ID;
  if (!account) throw new Error('Bitte --account act_<id> angeben oder META_AD_ACCOUNT_ID setzen.');
  const accountId = normalizeAccountId(account);

  const conversionArg = str(args.conversion) ?? 'purchase';
  const actionType = CONVERSION_ACTION_TYPE_PRESETS[conversionArg] ?? conversionArg;
  const preset = (str(args.preset) ?? 'last_30d') as Extract<DateWindow, { datePreset: string }>['datePreset'];
  const window: DateWindow =
    str(args.since) && str(args.until) ? { since: str(args.since)!, until: str(args.until)! } : { datePreset: preset };

  const client = new MetaClient({
    accessToken: process.env.META_ACCESS_TOKEN ?? '',
    appSecret: process.env.META_APP_SECRET || undefined,
    apiVersion: process.env.META_API_VERSION || undefined,
  });

  const started = Date.now();
  const account_ = await client.getAdAccount(accountId);
  console.log(`Zugriff ok: ${account_.name ?? '?'} (${account_.id}), Währung ${account_.currency ?? '?'}, Zeitzone ${account_.timezone_name ?? '?'}`);

  const [rawAds, rawInsights] = await Promise.all([client.getAds(accountId), client.getAdInsightsDaily(accountId, window)]);
  const snapshot = buildApiSnapshot(rawAds, rawInsights, { actionType });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);

  const rowLimit = Number(str(args.rows) ?? 60);
  console.log(`\n## Tageswerte je Ad (erste ${Math.min(rowLimit, snapshot.metrics.length)} von ${snapshot.metrics.length} Zeilen)\n`);
  console.log(formatDailyTable(snapshot, rowLimit));
  console.log(`\n## Summe je Ad über den Zeitraum (Conversion = ${actionType})\n`);
  console.log(formatAdSummaryTable(snapshot));

  const actionTypes = summarizeActionTypes(rawInsights);
  console.log('\n## Gefundene action_types (für die Wahl des Ziel-Events)\n');
  console.log(
    formatTable(
      ['action_type', 'Anzahl', 'Wert', 'Zeilen'],
      actionTypes.map((a) => [a.actionType, a.count, a.value === null ? '-' : a.value.toFixed(2), a.rows]),
    ),
  );

  const has3s = actionTypes.some((a) => a.actionType === VIEWS_3S_ACTION_TYPE);
  const dates = snapshot.metrics.map((m) => m.date).sort();
  console.log('\n## Checks für docs/phase0.md\n');
  console.log(`- Ads: ${snapshot.ads.length}, Ad-Tage: ${snapshot.metrics.length}, Zeitraum ${dates[0] ?? '-'} bis ${dates.at(-1) ?? '-'}`);
  console.log(`- 3s-Views (${VIEWS_3S_ACTION_TYPE}) auf Ad-Ebene gefunden: ${has3s ? 'ja' : 'NEIN, prüfen'}`);
  console.log(`- Conversion-Typ ${actionType} gefunden: ${actionTypes.some((a) => a.actionType === actionType) ? 'ja' : 'NEIN, anderen action_type wählen'}`);
  console.log(`- Requests: ${client.requestCount}, Dauer: ${seconds} s`);
  console.log(`- Usage-Header der letzten Antwort: ${JSON.stringify(client.lastUsageHeaders)}`);

  const out = str(args.out);
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify({ accountId, actionType, window, snapshot, actionTypes }, null, 2));
    console.log(`\nRohdaten gespeichert in ${out} (enthält Kundendaten, nicht committen).`);
  }
}

main().catch((err: unknown) => {
  if (err instanceof MetaApiError) {
    console.error(err.message);
    if (err.fbtraceId) console.error(`fbtrace_id: ${err.fbtraceId}`);
  } else {
    console.error(redactSecrets(err instanceof Error ? err.message : String(err)));
  }
  process.exit(1);
});

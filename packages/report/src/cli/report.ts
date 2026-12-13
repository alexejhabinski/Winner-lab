/**
 * Weekly report without UI (Phase 1).
 *
 *   npm run report -- --account <id> --week <JJJJ-WW>
 *                     [--csv <export.csv> | --snapshot <abzug.json>]
 *                     [--config <datei.json>] [--out <bericht.md>] [--sample 10]
 *
 * Data source: --csv, --snapshot, or the Meta API if neither is given
 * (needs metaAccountId in the config and META_ACCESS_TOKEN in .env).
 * Config default: config/accounts/<id>.json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { addDays, evaluateWeek, parseIsoWeek } from '@winner-lab/engine';
import { buildApiSnapshot, CONVERSION_ACTION_TYPE_PRESETS, MetaApiError, MetaClient, redactSecrets } from '@winner-lab/meta';
import { loadDotEnv, parseArgs, str } from '@winner-lab/meta/src/cli/args';
import { parseAccountConfig } from '../config';
import { snapshotFromCsv, snapshotFromJson, toEngineInput, type SnapshotResult, type SourceKind } from '../data';
import { formatConfigIssue, formatDataIssue, SOURCE_LABEL } from '../i18n/de';
import { renderWeeklyReport } from '../markdown';

/**
 * Days of history loaded from the API before the week end (totals, fatigue best value).
 * UNVERIFIZIERT: A10 in docs/rules.md, whether 90 days are enough as "total".
 */
const API_HISTORY_DAYS = 90;

function fail(lines: string[]): never {
  for (const line of lines) console.error(line);
  process.exit(1);
}

async function main(): Promise<void> {
  loadDotEnv();
  const args = parseArgs(process.argv.slice(2));
  const account = str(args.account);
  const weekArg = str(args.week);
  if (!account || !weekArg) fail(['Aufruf: npm run report -- --account <id> --week <JJJJ-WW> [--csv <datei> | --snapshot <datei>] [--out <datei>] [--sample 10]']);

  const week = parseIsoWeek(weekArg);
  const configPath = str(args.config) ?? `config/accounts/${account}.json`;
  if (!existsSync(configPath)) {
    fail([`Konfiguration ${configPath} nicht gefunden.`, 'Lege sie nach dem Muster config/accounts/example.json an oder gib --config an.']);
  }
  const parsed = parseAccountConfig(JSON.parse(readFileSync(configPath, 'utf8')));
  if (!parsed.ok) fail([`Konfiguration ${configPath} ist ungültig:`, ...parsed.errors.map((e) => `- ${formatConfigIssue(e)}`)]);
  const { config, rules } = parsed;

  let source: SourceKind;
  let loaded: SnapshotResult;
  const csvPath = str(args.csv);
  const snapshotPath = str(args.snapshot);
  if (csvPath) {
    source = 'csv';
    loaded = snapshotFromCsv(readFileSync(csvPath, 'utf8'), config);
  } else if (snapshotPath) {
    source = 'snapshot';
    loaded = snapshotFromJson(JSON.parse(readFileSync(snapshotPath, 'utf8')));
  } else {
    source = 'api';
    if (!config.metaAccountId) fail(['Für die Meta API fehlt "metaAccountId" in der Konfiguration. Alternativ --csv oder --snapshot nutzen.']);
    const actionType = config.conversionActionType ?? CONVERSION_ACTION_TYPE_PRESETS.purchase!;
    const client = new MetaClient({
      accessToken: process.env.META_ACCESS_TOKEN ?? '',
      appSecret: process.env.META_APP_SECRET || undefined,
      apiVersion: process.env.META_API_VERSION || undefined,
    });
    const today = new Date().toISOString().slice(0, 10);
    const until = week.end < today ? week.end : today;
    const [ads, insights] = await Promise.all([
      client.getAds(config.metaAccountId),
      client.getAdInsightsDaily(config.metaAccountId, { since: addDays(week.end, -(API_HISTORY_DAYS - 1)), until }),
    ]);
    loaded = { ok: true, snapshot: buildApiSnapshot(ads, insights, { actionType }), warnings: [] };
  }
  if (!loaded.ok) fail([`Daten konnten nicht gelesen werden (${SOURCE_LABEL[source]}):`, ...loaded.errors.map((e) => `- ${formatDataIssue(e)}`)]);

  const result = evaluateWeek(toEngineInput(loaded.snapshot, config, rules, week.label));
  const markdown = renderWeeklyReport(result, {
    accountName: config.name,
    currency: config.currency ?? loaded.snapshot.currency ?? 'EUR',
    targetEventLabel: config.targetEventLabel,
    sourceLabel: SOURCE_LABEL[source],
    notes: loaded.warnings.map(formatDataIssue),
    sampleSize: Number(str(args.sample) ?? 0) || 0,
  });

  const out = str(args.out);
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, markdown);
    console.error(`Bericht gespeichert: ${out}`);
  } else {
    process.stdout.write(markdown);
  }
}

main().catch((err: unknown) => {
  if (err instanceof MetaApiError) fail([err.message, ...(err.fbtraceId ? [`fbtrace_id: ${err.fbtraceId}`] : [])]);
  fail([redactSecrets(err instanceof Error ? err.message : String(err))]);
});

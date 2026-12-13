/**
 * Phase 0 fallback: reads an Ads Manager CSV export and prints it as a table.
 *
 *   npm run import:csv -- --file export.csv [--conversion-column "Purchases"]
 *                         [--value-column "Purchases conversion value"]
 *                         [--decimal auto|.|,] [--out data/import.json]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { importAdsManagerCsv } from '../csv';
import { formatCsvIssueDe } from '../i18n/de';
import { formatAdSummaryTable, formatDailyTable } from '../table';
import { parseArgs, str } from './args';

const args = parseArgs(process.argv.slice(2));
const file = str(args.file);
if (!file) {
  console.error('Bitte --file <pfad.csv> angeben.');
  process.exit(1);
}

const decimal = str(args.decimal);
const result = importAdsManagerCsv(readFileSync(file, 'utf8'), {
  conversionColumn: str(args['conversion-column']),
  conversionValueColumn: str(args['value-column']),
  decimalSeparator: decimal === '.' || decimal === ',' ? decimal : 'auto',
});

for (const w of result.warnings) console.warn(`Hinweis: ${formatCsvIssueDe(w)}`);

if (!result.ok) {
  console.error(`Import fehlgeschlagen (${result.errors.length} Fehler):`);
  for (const e of result.errors) console.error(`- ${formatCsvIssueDe(e)}`);
  process.exit(1);
}

const { snapshot, detected } = result;
const dates = snapshot.metrics.map((m) => m.date).sort();
console.log(
  `Import ok: ${snapshot.ads.length} Ads, ${snapshot.metrics.length} Ad-Tage, ${dates[0]} bis ${dates.at(-1)}, ` +
    `Währung ${snapshot.currency ?? '?'}, Trennzeichen "${detected.delimiter === '\t' ? 'Tab' : detected.delimiter}", ` +
    `Dezimalzeichen "${detected.decimalSeparator}"`,
);
console.log('Zugeordnete Spalten:');
for (const [canonical, header] of Object.entries(detected.columns)) console.log(`  ${canonical.padEnd(16)} <- ${header}`);
console.log('\n## Tageswerte je Ad\n');
console.log(formatDailyTable(snapshot, Number(str(args.rows) ?? 60)));
console.log('\n## Summe je Ad\n');
console.log(formatAdSummaryTable(snapshot));

const out = str(args.out);
if (out) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(snapshot, null, 2));
  console.log(`\nGespeichert in ${out}.`);
}

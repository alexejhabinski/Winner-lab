/**
 * German texts (Du-Form) for the weekly report, its config and data errors.
 * All report wording lives here; markdown.ts only assembles the pieces.
 */
import { de as engineDe } from '@winner-lab/engine';
import { formatCsvIssueDe } from '@winner-lab/meta';
import type { ConfigIssue } from '../config';
import type { DataIssue, SourceKind } from '../data';

const { formatDateDe, formatMoney, formatNumber, formatPercent } = engineDe;

const ads = (n: number) => `${formatNumber(n)} ${n === 1 ? 'Ad' : 'Ads'}`;

export const SOURCE_LABEL: Record<SourceKind, string> = {
  csv: 'CSV-Export',
  snapshot: 'gespeicherter Abzug',
  api: 'Meta API',
};

export const reportDe = {
  title: (week: number, year: number, accountName: string) => `Wochenbericht KW ${week}/${year}: ${accountName}`,
  headerLine: (p: { start: string; end: string; targetEvent: string; targetCpa: string; source: string; dataFrom: string | null; dataTo: string | null }) =>
    `${formatDateDe(p.start)} bis ${formatDateDe(p.end)} · Ziel-Event: ${p.targetEvent} · Ziel-CPA ${p.targetCpa} · Daten: ${p.source}, ${
      p.dataFrom && p.dataTo ? `${formatDateDe(p.dataFrom)} bis ${formatDateDe(p.dataTo)}` : 'keine'
    }`,
  defaultTargetEvent: 'Conversions',

  summaryHeader: ['Spend der Woche', 'Conversions', 'CPA gegen Ziel', 'Neue Konzepte'],
  cpaNone: (target: string) => `keine Conversion (Ziel ${target})`,
  cpaValue: (cpa: string, target: string, onTarget: boolean) => `${cpa} (Ziel ${target}, ${onTarget ? 'im Ziel' : 'über Ziel'})`,
  mixBand: (min: number, max: number) => `Ziel ${formatPercent(min)} bis ${formatPercent(max)}`,
  mixUnknown: (band: string) => `unbekannt (${band})`,
  mixNoNewAds: (band: string) => `keine neuen Ads (${band})`,
  mixValue: (concepts: number, newAds: number, share: number, band: string, status: string) =>
    `${formatNumber(concepts)} von ${formatNumber(newAds)} neuen ${newAds === 1 ? 'Ad' : 'Ads'} (${formatPercent(share)}, ${band}, ${status})`,

  hintsTitle: 'Hinweise',
  columnTitle: (label: string, count: number) => `${label} (${count})`,
  emptyColumn: 'Keine Ads.',
  tableHeader: ['Ad', 'Spend gesamt', 'CPA gesamt', 'Hook Rate / CTR 7 Tage', 'Begründung', 'Regel'],
  adId: (id: string) => `ID ${id}`,
  hookRate: (share: number) => `Hook ${formatPercent(share, 1)}`,
  ctr: (share: number) => `CTR ${formatPercent(share, 1)}`,
  noValue: '-',
  activity: (active: number, inactive: number) =>
    `Aktiv in dieser Woche: ${ads(active)}. Ohne Auslieferung in dieser Woche: ${ads(inactive)}.`,

  sampleTitle: 'Stichprobe für den Coach-Abgleich',
  sampleIntro: 'Bitte trage je Zeile ein, ob du die Empfehlung genauso geben würdest. Abnahme Phase 1: mindestens 8 von 10 stimmen.',
  sampleHeader: ['#', 'Ad', 'Empfehlung', 'Begründung', 'Stimmt? (ja/nein)', 'Deine Einschätzung'],
  sampleRecommendation: (column: string, rule: string) => `${column} (${rule})`,
  sampleShort: (n: number) => `Nur ${ads(n)} mit Auslieferung in dieser Woche.`,

  money: formatMoney,
  number: formatNumber,
};

export function formatConfigIssue(issue: ConfigIssue): string {
  switch (issue.code) {
    case 'not_object':
      return 'Die Konfiguration muss ein JSON-Objekt sein.';
    case 'required':
      return `"${issue.field}" fehlt.`;
    case 'not_string':
      return `"${issue.field}" muss Text sein.`;
    case 'not_object_field':
      return `"${issue.field}" muss ein Objekt sein.`;
    case 'invalid_currency':
      return `"${issue.field}" muss ein ISO-Code wie EUR sein.`;
    case 'invalid_decimal_separator':
      return `"${issue.field}" muss ".", "," oder "auto" sein.`;
    case 'invalid_parents':
      return `"${issue.field}" muss ein Objekt von Ad-ID zu Parent-Ad-ID sein.`;
    case 'rules_missing':
      return '"rules" fehlt, mindestens "rules.targetCpa" ist nötig.';
    case 'rule':
      return `Regel: ${engineDe.formatRuleError(issue.error)}`;
  }
}

export function formatDataIssue(issue: DataIssue): string {
  switch (issue.code) {
    case 'csv':
      return formatCsvIssueDe(issue.issue);
    case 'invalid_snapshot':
      return 'Die JSON-Datei enthält keinen gültigen Abzug (ads und metrics fehlen).';
  }
}

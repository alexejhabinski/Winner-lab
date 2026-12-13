/**
 * CSV import of an Ads Manager export at ad level, broken down by day.
 * Fallback for accounts without API access (docs/plan.md 6.1).
 *
 * Design goal: never misread numbers silently. Anything ambiguous is an
 * error with a row number, not a guess.
 */
import { parse } from 'csv-parse/sync';
import type { AccountSnapshot, AdDailyMetrics, AdInfo } from './types';

export type CanonicalColumn =
  | 'ad_id'
  | 'ad_name'
  | 'date'
  | 'spend'
  | 'impressions'
  | 'reach'
  | 'views_3s'
  | 'thruplays'
  | 'outbound_clicks'
  | 'conversions'
  | 'conversion_value'
  | 'campaign_name'
  | 'adset_name';

export interface CsvIssue {
  code:
    | 'empty_file'
    | 'missing_column'
    | 'conversion_column_not_found'
    | 'invalid_number'
    | 'mixed_decimal_separators'
    | 'invalid_date'
    | 'duplicate_row'
    | 'skipped_row_without_ad_id'
    | 'no_data_rows';
  severity: 'error' | 'warning';
  /** Line number in the file (header = line 1). */
  row?: number;
  column?: string;
  value?: string;
}

export interface CsvImportOptions {
  /** Header of the target event column, e.g. "Purchases", "Käufe" or "Leads". */
  conversionColumn?: string;
  /** Header of the conversion value column, e.g. "Purchases conversion value". */
  conversionValueColumn?: string;
  /** Default 'auto': detected from the data, errors on mixed formats. */
  decimalSeparator?: '.' | ',' | 'auto';
}

export interface CsvDetected {
  delimiter: string;
  decimalSeparator: '.' | ',';
  /** Which file header was mapped to which canonical column. */
  columns: Partial<Record<CanonicalColumn, string>>;
}

export type CsvImportResult =
  | { ok: true; snapshot: AccountSnapshot; warnings: CsvIssue[]; detected: CsvDetected }
  | { ok: false; errors: CsvIssue[]; warnings: CsvIssue[] };

/**
 * Accepted headers per canonical column, compared after normalizeHeader().
 * The canonical names themselves (first entry) form our own template, see
 * packages/meta/templates/winner-lab-vorlage.csv.
 * UNVERIFIZIERT: the English and German Ads Manager headers below must be
 * checked against a real export of a test customer (docs/phase0.md).
 */
export const COLUMN_ALIASES: Record<CanonicalColumn, string[]> = {
  ad_id: ['ad_id', 'ad id', 'anzeigen-id', 'anzeigen id'],
  ad_name: ['ad_name', 'ad name', 'anzeigenname', 'name der anzeige'],
  date: ['date', 'day', 'tag', 'datum', 'reporting starts', 'berichtsbeginn'],
  spend: ['spend', 'amount spent', 'ausgegebener betrag'],
  impressions: ['impressions', 'impressionen'],
  reach: ['reach', 'reichweite'],
  views_3s: ['views_3s', '3-second video plays', '3-sekunden-video-wiedergaben', '3-sekunden-videowiedergaben'],
  thruplays: ['thruplays'],
  outbound_clicks: ['outbound_clicks', 'outbound clicks', 'ausgehende klicks'],
  conversions: ['conversions'],
  conversion_value: ['conversion_value'],
  campaign_name: ['campaign_name', 'campaign name', 'kampagnenname', 'name der kampagne'],
  adset_name: ['adset_name', 'ad set name', 'anzeigengruppenname', 'name der anzeigengruppe'],
};

/** German labels for error messages. */
export const COLUMN_LABEL_DE: Record<CanonicalColumn, string> = {
  ad_id: 'Anzeigen-ID',
  ad_name: 'Anzeigenname',
  date: 'Tag',
  spend: 'Ausgegebener Betrag',
  impressions: 'Impressionen',
  reach: 'Reichweite',
  views_3s: '3-Sekunden-Video-Wiedergaben',
  thruplays: 'ThruPlays',
  outbound_clicks: 'Ausgehende Klicks',
  conversions: 'Conversions (Ziel-Event)',
  conversion_value: 'Conversion-Wert',
  campaign_name: 'Kampagnenname',
  adset_name: 'Anzeigengruppenname',
};

const REQUIRED: CanonicalColumn[] = [
  'ad_id',
  'ad_name',
  'date',
  'spend',
  'impressions',
  'reach',
  'views_3s',
  'thruplays',
  'outbound_clicks',
  'conversions',
];
const INTEGER_COLUMNS: CanonicalColumn[] = ['impressions', 'reach', 'views_3s', 'thruplays', 'outbound_clicks'];
const DECIMAL_COLUMNS: CanonicalColumn[] = ['spend', 'conversions', 'conversion_value'];

export function normalizeHeader(header: string): string {
  return header
    .replace(/^﻿/, '')
    .replace(/[‐‑‒–]/g, '-')
    .replace(/ /g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s*\([a-z]{3}\)$/, '')
    .replace(/\s+/g, ' ');
}

function currencyFromHeader(header: string | undefined): string | null {
  const match = header?.trim().match(/\(([A-Za-z]{3})\)$/);
  return match?.[1] ? match[1].toUpperCase() : null;
}

export function detectDelimiter(firstLine: string): string {
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch] = (counts[ch] ?? 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ',';
}

function parseDate(value: string): string | null {
  let y: string | undefined;
  let m: string | undefined;
  let d: string | undefined;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const de = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (iso) [, y, m, d] = iso;
  else if (de) [, d, m, y] = de;
  else return null;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d)) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

function parseNumber(raw: string, decimal: '.' | ',', integer: boolean): number | null {
  const value = raw.trim();
  if (value === '') return 0;
  const pattern = integer ? /^\d+$/ : decimal === ',' ? /^\d+(,\d+)?$/ : /^\d+(\.\d+)?$/;
  if (!pattern.test(value)) return null;
  return Number(decimal === ',' ? value.replace(',', '.') : value);
}

interface ParsedRecord {
  record: string[];
  info: { lines: number };
}

export function importAdsManagerCsv(content: string, options: CsvImportOptions = {}): CsvImportResult {
  const errors: CsvIssue[] = [];
  const warnings: CsvIssue[] = [];
  const text = content.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  if (firstLine.trim() === '') {
    return { ok: false, errors: [{ code: 'empty_file', severity: 'error' }], warnings };
  }

  const delimiter = detectDelimiter(firstLine);
  const parsed = parse(text, {
    delimiter,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: false,
    info: true,
  }) as unknown as ParsedRecord[];

  const header = parsed[0]?.record ?? [];
  const normalized = header.map(normalizeHeader);

  // Map canonical columns to header indexes.
  const index: Partial<Record<CanonicalColumn, number>> = {};
  const columns: Partial<Record<CanonicalColumn, string>> = {};
  const aliases: Record<CanonicalColumn, string[]> = { ...COLUMN_ALIASES };
  if (options.conversionColumn) aliases.conversions = [normalizeHeader(options.conversionColumn), ...aliases.conversions];
  if (options.conversionValueColumn) {
    aliases.conversion_value = [normalizeHeader(options.conversionValueColumn), ...aliases.conversion_value];
  }
  for (const column of Object.keys(aliases) as CanonicalColumn[]) {
    for (const alias of aliases[column]) {
      const i = normalized.indexOf(alias);
      if (i !== -1) {
        index[column] = i;
        columns[column] = header[i]?.replace(/^﻿/, '').trim();
        break;
      }
    }
  }

  for (const column of REQUIRED) {
    if (index[column] !== undefined) continue;
    if (column === 'conversions' && options.conversionColumn) {
      errors.push({ code: 'conversion_column_not_found', severity: 'error', column: options.conversionColumn });
    } else {
      errors.push({ code: 'missing_column', severity: 'error', column: COLUMN_LABEL_DE[column] });
    }
  }
  if (options.conversionValueColumn && index.conversion_value === undefined) {
    errors.push({ code: 'conversion_column_not_found', severity: 'error', column: options.conversionValueColumn });
  }
  if (errors.length > 0) return { ok: false, errors, warnings };

  const cell = (rec: string[], column: CanonicalColumn): string => {
    const i = index[column];
    return i === undefined ? '' : (rec[i] ?? '').trim();
  };

  // Keep only rows with an ad id; anything else is a summary row.
  const rows: ParsedRecord[] = [];
  for (const entry of parsed.slice(1)) {
    if (entry.record.every((v) => v.trim() === '')) continue;
    if (cell(entry.record, 'ad_id') === '') {
      warnings.push({ code: 'skipped_row_without_ad_id', severity: 'warning', row: entry.info.lines });
      continue;
    }
    rows.push(entry);
  }
  if (rows.length === 0) {
    return { ok: false, errors: [{ code: 'no_data_rows', severity: 'error' }], warnings };
  }

  // Decimal separator: explicit, or detected from decimal columns.
  let decimal: '.' | ',';
  if (options.decimalSeparator && options.decimalSeparator !== 'auto') {
    decimal = options.decimalSeparator;
  } else {
    let comma = false;
    let dot = false;
    for (const { record } of rows) {
      for (const column of DECIMAL_COLUMNS) {
        const v = cell(record, column);
        if (/^\d+,\d+$/.test(v)) comma = true;
        if (/^\d+\.\d+$/.test(v)) dot = true;
      }
    }
    if (comma && dot) return { ok: false, errors: [{ code: 'mixed_decimal_separators', severity: 'error' }], warnings };
    decimal = comma ? ',' : '.';
  }

  const metrics: AdDailyMetrics[] = [];
  const ads = new Map<string, AdInfo>();
  const seen = new Set<string>();
  const hasValueColumn = index.conversion_value !== undefined;

  for (const { record, info } of rows) {
    const row = info.lines;
    const adId = cell(record, 'ad_id');
    const rawDate = cell(record, 'date');
    const date = parseDate(rawDate);
    if (!date) {
      errors.push({ code: 'invalid_date', severity: 'error', row, column: columns.date, value: rawDate });
      continue;
    }

    const num = (column: CanonicalColumn): number => {
      const raw = cell(record, column);
      const n = parseNumber(raw, decimal, INTEGER_COLUMNS.includes(column));
      if (n === null) {
        errors.push({ code: 'invalid_number', severity: 'error', row, column: columns[column], value: raw });
        return 0;
      }
      return n;
    };

    const errorCountBefore = errors.length;
    const metric: AdDailyMetrics = {
      adId,
      date,
      spend: num('spend'),
      impressions: num('impressions'),
      reach: num('reach'),
      views3s: num('views_3s'),
      thruplays: num('thruplays'),
      outboundClicks: num('outbound_clicks'),
      conversions: num('conversions'),
      conversionValue: hasValueColumn && cell(record, 'conversion_value') !== '' ? num('conversion_value') : null,
    };
    if (errors.length > errorCountBefore) continue;

    const key = `${adId}|${date}`;
    if (seen.has(key)) {
      errors.push({ code: 'duplicate_row', severity: 'error', row, value: adId });
      continue;
    }
    seen.add(key);
    metrics.push(metric);

    const existing = ads.get(adId);
    const name = cell(record, 'ad_name') || adId;
    if (!existing) {
      ads.set(adId, {
        adId,
        name,
        status: null,
        thumbnailUrl: null,
        campaignName: cell(record, 'campaign_name') || null,
        adsetName: cell(record, 'adset_name') || null,
        startedAt: date,
        sourceAdId: null,
      });
    } else if (existing.startedAt === null || date < existing.startedAt) {
      existing.startedAt = date;
    }
  }

  if (errors.length > 0) return { ok: false, errors, warnings };

  metrics.sort((a, b) => (a.adId === b.adId ? a.date.localeCompare(b.date) : a.adId.localeCompare(b.adId)));
  return {
    ok: true,
    snapshot: {
      source: 'csv',
      currency: currencyFromHeader(columns.spend),
      ads: [...ads.values()],
      metrics,
    },
    warnings,
    detected: { delimiter, decimalSeparator: decimal, columns },
  };
}

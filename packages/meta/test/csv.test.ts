import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectDelimiter, importAdsManagerCsv, normalizeHeader } from '../src/csv';
import { formatCsvIssueDe } from '../src/i18n/de';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const template = readFileSync(new URL('../templates/winner-lab-vorlage.csv', import.meta.url), 'utf8');

function expectOk(result: ReturnType<typeof importAdsManagerCsv>) {
  if (!result.ok) throw new Error(result.errors.map(formatCsvIssueDe).join('\n'));
  return result;
}

describe('importAdsManagerCsv with sample exports', () => {
  it('reads the English export (comma, decimal point, BOM, summary row) without errors', () => {
    const result = expectOk(importAdsManagerCsv(fixture('ads-manager-export-en.csv'), { conversionColumn: 'Purchases', conversionValueColumn: 'Purchases conversion value' }));
    expect(result.detected.delimiter).toBe(',');
    expect(result.detected.decimalSeparator).toBe('.');
    expect(result.detected.columns.date).toBe('Day');
    expect(result.snapshot.currency).toBe('EUR');
    expect(result.snapshot.ads).toHaveLength(4);
    expect(result.snapshot.metrics).toHaveLength(103);
    expect(result.warnings).toEqual([{ code: 'skipped_row_without_ad_id', severity: 'warning', row: 2 }]);
    const first = result.snapshot.metrics[0]!;
    expect(first).toEqual({
      adId: '120210000000000001',
      date: '2026-11-12',
      spend: 35.38,
      impressions: 2858,
      reach: 2524,
      views3s: 789,
      thruplays: 201,
      outboundClicks: 43,
      conversions: 1,
      conversionValue: 63.04,
    });
    // Blank cells: 0 for counts, null for missing conversion value.
    const second = result.snapshot.metrics[1]!;
    expect(second.conversions).toBe(0);
    expect(second.conversionValue).toBeNull();
  });

  it('reads the German export (semicolon, decimal comma, German dates, CRLF)', () => {
    const result = expectOk(importAdsManagerCsv(fixture('ads-manager-export-de.csv'), { conversionColumn: 'Käufe', conversionValueColumn: 'Conversion-Wert für Käufe' }));
    expect(result.detected.delimiter).toBe(';');
    expect(result.detected.decimalSeparator).toBe(',');
    expect(result.snapshot.metrics).toHaveLength(20);
    expect(result.snapshot.metrics[0]).toMatchObject({ date: '2026-11-12', spend: 35.38, conversionValue: 63.04 });
  });

  it('reads our own template headers', () => {
    const csv = `${template}1,Ad A,2026-12-01,10.50,1000,900,250,60,12,1,49.90,,\n`;
    const result = expectOk(importAdsManagerCsv(csv));
    expect(result.snapshot.metrics[0]).toMatchObject({ spend: 10.5, views3s: 250, conversions: 1, conversionValue: 49.9 });
    expect(result.snapshot.currency).toBeNull();
  });
});

describe('importAdsManagerCsv errors', () => {
  const header = 'Ad ID,Ad name,Day,Amount spent (EUR),Impressions,Reach,3-second video plays,ThruPlays,Outbound clicks,Purchases';

  it('reports every missing required column', () => {
    const result = importAdsManagerCsv('Ad ID,Ad name,Day\n1,A,2026-12-01\n', { conversionColumn: 'Purchases' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.map((e) => e.column)).toEqual([
      'Ausgegebener Betrag',
      'Impressionen',
      'Reichweite',
      '3-Sekunden-Video-Wiedergaben',
      'ThruPlays',
      'Ausgehende Klicks',
      'Purchases',
    ]);
    expect(result.errors.at(-1)?.code).toBe('conversion_column_not_found');
    expect(formatCsvIssueDe(result.errors[0]!)).toContain('Füge sie im Werbeanzeigenmanager');
  });

  it('requires a conversion column when none is configured', () => {
    const result = importAdsManagerCsv(`${header}\n1,A,2026-12-01,1,1,1,1,1,1,1\n`);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toEqual([{ code: 'missing_column', severity: 'error', column: 'Conversions (Ziel-Event)' }]);
  });

  it('rejects invalid dates with the line number', () => {
    const result = importAdsManagerCsv(`${header}\n1,A,2026-02-30,1,1,1,1,1,1,1\n1,A,12/01/2026,1,1,1,1,1,1,1\n`, { conversionColumn: 'Purchases' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      { code: 'invalid_date', severity: 'error', row: 2, column: 'Day', value: '2026-02-30' },
      { code: 'invalid_date', severity: 'error', row: 3, column: 'Day', value: '12/01/2026' },
    ]);
  });

  it('rejects thousands separators in integer columns instead of misreading them', () => {
    const result = importAdsManagerCsv(`${header}\n1,A,2026-12-01,10.5,"1,234",1,1,1,1,1\n`, { conversionColumn: 'Purchases' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: 'invalid_number', row: 2, column: 'Impressions', value: '1,234' });
  });

  it('rejects mixed decimal separators', () => {
    const result = importAdsManagerCsv(`${header}\n1,A,2026-12-01,10.5,1,1,1,1,1,1\n2,B,2026-12-01,"10,5",1,1,1,1,1,1\n`, { conversionColumn: 'Purchases' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]?.code).toBe('mixed_decimal_separators');
  });

  it('rejects negative and non-numeric values', () => {
    const result = importAdsManagerCsv(`${header}\n1,A,2026-12-01,-3,1,1,1,1,1,1\n2,A,2026-12-01,n/a,1,1,1,1,1,1\n`, { conversionColumn: 'Purchases' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.value)).toEqual(['-3', 'n/a']);
  });

  it('rejects duplicate ad-day rows, e.g. from an extra placement breakdown', () => {
    const result = importAdsManagerCsv(`${header}\n1,A,2026-12-01,1,1,1,1,1,1,1\n1,A,2026-12-01,2,1,1,1,1,1,1\n`, { conversionColumn: 'Purchases' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toEqual([{ code: 'duplicate_row', severity: 'error', row: 3, value: '1' }]);
  });

  it('fails on empty files and files with only summary rows', () => {
    expect(importAdsManagerCsv('')).toMatchObject({ ok: false, errors: [{ code: 'empty_file' }] });
    const onlySummary = importAdsManagerCsv(`${header}\n,,,100,1000,900,10,5,3,2\n`, { conversionColumn: 'Purchases' });
    expect(onlySummary).toMatchObject({ ok: false, errors: [{ code: 'no_data_rows' }] });
  });

  it('honours an explicit decimal separator', () => {
    const result = importAdsManagerCsv(`${header}\n1,A,2026-12-01,10.5,1,1,1,1,1,1\n`, { conversionColumn: 'Purchases', decimalSeparator: ',' });
    expect(result.ok).toBe(false);
  });
});

describe('header and delimiter helpers', () => {
  it('normalizes headers', () => {
    expect(normalizeHeader('﻿Amount spent (EUR)')).toBe('amount spent');
    expect(normalizeHeader('  Ad set   name ')).toBe('ad set name');
    expect(normalizeHeader('3‑second video plays')).toBe('3-second video plays');
  });

  it('detects delimiters outside quotes', () => {
    expect(detectDelimiter('a,b,c')).toBe(',');
    expect(detectDelimiter('"a,b";c;d')).toBe(';');
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
  });
});

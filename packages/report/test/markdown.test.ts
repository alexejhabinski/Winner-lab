import { describe, expect, it } from 'vitest';
import { evaluateWeek, type DailyMetric } from '@winner-lab/engine';
import { resolveRules } from '@winner-lab/engine';
import { cell, renderWeeklyReport } from '../src/markdown';

const rulesResult = resolveRules({ targetCpa: 40, trackingGuard: false });
if (!rulesResult.ok) throw new Error('invalid rules');
const rules = rulesResult.rules;

function day(adId: string, date: string, spend: number, conversions: number): DailyMetric {
  return { adId, date, spend, impressions: 1000, views3s: 0, thruplays: 0, outboundClicks: 10, conversions };
}

const dates = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];

function result(metrics: DailyMetric[], ads = [{ adId: 'a', name: 'Ad | mit Pipe' }]) {
  return evaluateWeek({ week: '2026-W50', ads, metrics, rules, parentsKnown: true });
}

const meta = { accountName: 'Testkunde', currency: 'EUR', targetEventLabel: 'Leads', sourceLabel: 'CSV-Export' };

describe('cell', () => {
  it('escapes pipes, backslashes and line breaks', () => {
    expect(cell('a|b')).toBe('a\\|b');
    expect(cell('a\\b')).toBe('a\\\\b');
    expect(cell('a\nb\r\nc')).toBe('a b c');
  });
});

describe('renderWeeklyReport', () => {
  // One ad without conversions above 3x target CPA: lands in "Stoppen".
  const md = renderWeeklyReport(result(dates.map((d) => day('a', d, 20, 0))), meta);

  it('has title, header line and summary', () => {
    expect(md).toContain('# Wochenbericht KW 50/2026: Testkunde');
    expect(md).toContain('07.12.2026 bis 13.12.2026 · Ziel-Event: Leads · Ziel-CPA 40,00');
    expect(md).toContain('| Spend der Woche | Conversions | CPA gegen Ziel | Neue Konzepte |');
  });

  it('always shows the four columns, empty ones with a placeholder', () => {
    for (const heading of ['## Stoppen (1)', '## Skalieren (0)', '## Iterieren (0)', '## Weiter testen (0)']) {
      expect(md).toContain(heading);
    }
    expect(md.match(/_Keine Ads\._/g)).toHaveLength(3);
  });

  it('writes reason and rule label into the row and escapes the ad name', () => {
    const row = md.split('\n').find((l) => l.includes('Ad \\| mit Pipe'));
    expect(row).toBeDefined();
    expect(row).toContain('ohne eine Conversion');
    expect(row).toContain('| Kein Ergebnis |');
  });

  it('uses singular and plural for ad counts', () => {
    expect(md).toContain('Aktiv in dieser Woche: 1 Ad. Ohne Auslieferung in dieser Woche: 0 Ads.');
  });

  it('adds the coach sample only when asked', () => {
    expect(md).not.toContain('Stichprobe');
    const withSample = renderWeeklyReport(result(dates.map((d) => day('a', d, 20, 0))), { ...meta, sampleSize: 10 });
    expect(withSample).toContain('## Stichprobe für den Coach-Abgleich');
    expect(withSample).toContain('| 1 | Ad \\| mit Pipe | Stoppen (Kein Ergebnis) |');
    expect(withSample).toContain('Nur 1 Ad mit Auslieferung in dieser Woche.');
  });

  it('lists engine warnings and extra notes as hints', () => {
    const partial = renderWeeklyReport(result(dates.slice(0, 5).map((d) => day('a', d, 5, 0))), {
      ...meta,
      notes: ['Zeile 7 übersprungen.'],
    });
    expect(partial).toContain('> **Hinweise**');
    expect(partial).toContain('> - Zeile 7 übersprungen.');
    expect(partial.split('\n').filter((l) => l.startsWith('> - '))).toHaveLength(2);
  });

  it('contains no em dash', () => {
    expect(md).not.toContain(String.fromCharCode(0x2014));
  });
});

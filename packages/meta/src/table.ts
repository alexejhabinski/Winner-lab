/**
 * Plain-text table output for the CLI scripts.
 */
import type { AccountSnapshot } from './types';

export function formatTable(headers: string[], rows: (string | number)[][]): string {
  const cells = rows.map((r) => r.map((c) => String(c)));
  const widths = headers.map((h, i) => Math.max(h.length, ...cells.map((r) => (r[i] ?? '').length)));
  const isNumeric = headers.map((_, i) => cells.length > 0 && cells.every((r) => /^-?[\d.,]+%?$|^$|^-$/.test(r[i] ?? '')));
  const line = (r: string[]) =>
    r.map((c, i) => (isNumeric[i] ? c.padStart(widths[i] ?? 0) : c.padEnd(widths[i] ?? 0))).join('  ');
  const sep = widths.map((w) => '-'.repeat(w)).join('  ');
  return [line(headers), sep, ...cells.map(line)].join('\n');
}

const money = (n: number) => n.toFixed(2);
const pct = (num: number, den: number) => (den > 0 ? `${((num / den) * 100).toFixed(1)}%` : '-');

/** One row per ad and day. */
export function formatDailyTable(snapshot: AccountSnapshot, limit?: number): string {
  const names = new Map(snapshot.ads.map((a) => [a.adId, a.name]));
  const rows = snapshot.metrics.slice(0, limit ?? snapshot.metrics.length).map((m) => [
    m.date,
    m.adId,
    truncate(names.get(m.adId) ?? '', 32),
    money(m.spend),
    m.impressions,
    m.reach,
    m.views3s,
    m.thruplays,
    m.outboundClicks,
    m.conversions,
    m.conversionValue === null ? '-' : money(m.conversionValue),
  ]);
  return formatTable(
    ['Datum', 'Ad-ID', 'Name', 'Spend', 'Impr.', 'Reach', '3s-Views', 'ThruPlays', 'Outb. Klicks', 'Conv.', 'Wert'],
    rows,
  );
}

/** One row per ad over the whole period, with the KPIs from docs/plan.md 6.1 as sanity check. */
export function formatAdSummaryTable(snapshot: AccountSnapshot): string {
  const byAd = new Map<string, { spend: number; impr: number; v3: number; tp: number; clicks: number; conv: number; days: number }>();
  for (const m of snapshot.metrics) {
    const s = byAd.get(m.adId) ?? { spend: 0, impr: 0, v3: 0, tp: 0, clicks: 0, conv: 0, days: 0 };
    s.spend += m.spend;
    s.impr += m.impressions;
    s.v3 += m.views3s;
    s.tp += m.thruplays;
    s.clicks += m.outboundClicks;
    s.conv += m.conversions;
    s.days += 1;
    byAd.set(m.adId, s);
  }
  const names = new Map(snapshot.ads.map((a) => [a.adId, a.name]));
  const rows = [...byAd.entries()]
    .sort((a, b) => b[1].spend - a[1].spend)
    .map(([adId, s]) => [
      adId,
      truncate(names.get(adId) ?? '', 32),
      s.days,
      money(s.spend),
      s.conv,
      s.conv > 0 ? money(s.spend / s.conv) : '-',
      s.v3 > 0 ? pct(s.v3, s.impr) : '-',
      pct(s.tp, s.v3),
      pct(s.clicks, s.impr),
    ]);
  return formatTable(['Ad-ID', 'Name', 'Tage', 'Spend', 'Conv.', 'CPA', 'Hook Rate', 'Hold Rate', 'CTR'], rows);
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

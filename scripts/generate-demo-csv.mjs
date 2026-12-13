#!/usr/bin/env node
// Generates packages/report/demo/demo-export.csv: a fictional Ads Manager
// export (English headers) in which every rule fires once in week 2026-W50
// (07.12.2026 to 13.12.2026) at a target CPA of 40 EUR.
// Run: node scripts/generate-demo-csv.mjs
import { writeFileSync } from 'node:fs';

const OUT = new URL('../packages/report/demo/demo-export.csv', import.meta.url);
const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const d = (s) => Date.parse(`${s}T00:00:00Z`);

/**
 * spend: EUR per day; cpm: EUR per 1000 impressions; hook(date) and ctr(date)
 * as shares; conv(date, index) returns conversions for that day.
 */
const ads = [
  {
    id: '120230000000000001', name: 'UGC Video - Schmerzpunkt Hook v1', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-10-20', to: '2026-12-13', spend: 30, hook: () => 0.25, ctr: () => 0.012, conv: () => 1,
  },
  {
    id: '120230000000000002', name: 'UGC Video - Vorher Nachher', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-11-10', to: '2026-12-13', spend: 25, hook: (s) => (s < '2026-12-02' ? 0.3 : 0.16), ctr: () => 0.011,
    conv: (s, i) => (i % 4 === 3 ? 0 : 1),
  },
  {
    id: '120230000000000003', name: 'Static - Testimonial Kundin', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-12-05', to: '2026-12-13', spend: 15, hook: null, ctr: () => 0.009, conv: () => 0,
  },
  {
    id: '120230000000000004', name: 'Carousel - Produktvorteile', campaign: 'Retargeting', adset: 'Website 30 Tage',
    from: '2026-11-20', to: '2026-12-13', spend: 10, hook: null, ctr: () => 0.014,
    conv: (s) => (s === '2026-11-26' || s === '2026-12-09' ? 1 : 0),
  },
  {
    id: '120230000000000005', name: 'UGC Video - Gründerstory', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-11-01', to: '2026-12-13', spend: 20, hook: () => 0.22, ctr: () => 0.01,
    // Until 06.12. CPA about 47 (3 conversions per 7 days), in week 50 CPA 70 (2 conversions).
    conv: (s, i) => (s >= '2026-12-07' ? (s === '2026-12-08' || s === '2026-12-12' ? 1 : 0) : [0, 2, 4].includes(i % 7) ? 1 : 0),
  },
  {
    id: '120230000000000006', name: 'Static - Angebot 20 Prozent', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-12-10', to: '2026-12-13', spend: 10, hook: null, ctr: () => 0.01, conv: () => 0,
  },
  {
    id: '120230000000000007', name: 'UGC Video - Schmerzpunkt Hook v2 (Iteration)', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-12-08', to: '2026-12-13', spend: 20, hook: () => 0.27, ctr: () => 0.013, conv: (s, i) => (i === 0 || i === 2 || i === 4 || i === 5 ? 1 : 0),
  },
  {
    id: '120230000000000008', name: 'Static - Social Proof', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-11-25', to: '2026-12-13', spend: 8, hook: null, ctr: () => 0.01,
    conv: (s) => (['2026-11-28', '2026-12-03', '2026-12-10'].includes(s) ? 1 : 0),
  },
  {
    id: '120230000000000009', name: 'Video - Unboxing', campaign: 'TOF Testing', adset: 'Interessen Eltern',
    from: '2026-11-15', to: '2026-12-13', spend: 4, hook: (s) => (s < '2026-12-03' ? 0.3 : 0.15), ctr: () => 0.01,
    conv: (s) => (s === '2026-12-12' ? 1 : 0),
  },
  {
    id: '120230000000000010', name: 'Static - Alte Kampagne', campaign: 'Retargeting', adset: 'Website 30 Tage',
    from: '2026-10-15', to: '2026-11-29', spend: 10, hook: null, ctr: () => 0.01, conv: (s, i) => (i % 5 === 0 ? 1 : 0),
  },
  {
    id: '120230000000000011', name: 'UGC Video - Schmerzpunkt Hook v3 (Iteration)', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-12-11', to: '2026-12-13', spend: 12, hook: () => 0.24, ctr: () => 0.011, conv: () => 0,
  },
  {
    id: '120230000000000012', name: 'Static - Neues Konzept Garantie', campaign: 'TOF Testing', adset: 'Broad DE',
    from: '2026-12-09', to: '2026-12-13', spend: 9, hook: null, ctr: () => 0.012, conv: (s) => (s === '2026-12-11' ? 1 : 0),
  },
];

const header = [
  'Campaign name', 'Ad set name', 'Ad name', 'Ad ID', 'Day', 'Amount spent (EUR)', 'Impressions', 'Reach',
  '3-second video plays', 'ThruPlays', 'Outbound clicks', 'Purchases', 'Purchases conversion value',
];
const rows = [header.join(',')];
for (const ad of ads) {
  for (let ms = d(ad.from), i = 0; ms <= d(ad.to); ms += DAY, i++) {
    const date = iso(ms);
    const impressions = Math.round((ad.spend / 14) * 1000);
    const views = ad.hook ? Math.round(impressions * ad.hook(date)) : 0;
    const conv = ad.conv(date, i);
    rows.push([
      ad.campaign, ad.adset, ad.name, ad.id, date, ad.spend.toFixed(2), impressions, Math.round(impressions * 0.85),
      views || '', views ? Math.round(views * 0.25) : '', Math.round(impressions * ad.ctr(date)), conv || '',
      conv ? (conv * 69.9).toFixed(2) : '',
    ].join(','));
  }
}
writeFileSync(OUT, `${rows.join('\n')}\n`);
console.log(`${rows.length - 1} Zeilen geschrieben: ${OUT.pathname}`);

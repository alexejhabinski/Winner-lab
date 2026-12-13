import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RawInsightsRow } from '../src/client';
import { buildApiSnapshot, normalizeInsightsRow, summarizeActionTypes } from '../src/normalize';

const page = (name: string) =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')) as { data: RawInsightsRow[] };
const rows = [...page('insights-page-1.json').data, ...page('insights-page-2.json').data];
const purchase = { actionType: 'omni_purchase' };

describe('normalizeInsightsRow', () => {
  it('maps a video ad row with conversions and value', () => {
    expect(normalizeInsightsRow(rows[0]!, purchase)).toEqual({
      adId: '120210000000000001',
      date: '2026-12-01',
      spend: 41.27,
      impressions: 3120,
      reach: 2788,
      views3s: 842,
      thruplays: 203,
      outboundClicks: 48,
      conversions: 2,
      conversionValue: 129.8,
    });
  });

  it('counts only the configured action type, not the pixel duplicate', () => {
    const pixel = normalizeInsightsRow(rows[0]!, { actionType: 'offsite_conversion.fb_pixel_purchase' });
    expect(pixel.conversions).toBe(2);
    const lead = normalizeInsightsRow(rows[0]!, { actionType: 'lead' });
    expect(lead.conversions).toBe(0);
    expect(lead.conversionValue).toBeNull();
  });

  it('treats missing video and action fields of a static ad as 0', () => {
    const m = normalizeInsightsRow(rows[1]!, purchase);
    expect(m.views3s).toBe(0);
    expect(m.thruplays).toBe(0);
    expect(m.conversions).toBe(0);
    expect(m.conversionValue).toBeNull();
    expect(m.outboundClicks).toBe(15);
  });

  it('rejects rows spanning several days and invalid numbers', () => {
    expect(() => normalizeInsightsRow({ ...rows[0]!, date_stop: '2026-12-07' }, purchase)).toThrow(/mehrere Tage/);
    expect(() => normalizeInsightsRow({ ...rows[0]!, spend: 'abc' }, purchase)).toThrow(/spend/);
    expect(() => normalizeInsightsRow({ ...rows[0]!, ad_id: undefined }, purchase)).toThrow(/ad_id/);
  });
});

describe('buildApiSnapshot', () => {
  it('joins ads with insights and adds ads that only appear in insights', () => {
    const snapshot = buildApiSnapshot(
      [
        {
          id: '120210000000000001',
          name: 'UGC Video - Hook Schmerzpunkt v1',
          effective_status: 'ACTIVE',
          created_time: '2026-11-20T10:00:00+0100',
          creative: { thumbnail_url: 'https://example.com/t.jpg' },
          campaign: { name: 'TOF Testing' },
          adset: { name: 'Broad DE' },
        },
      ],
      rows,
      purchase,
    );
    expect(snapshot.source).toBe('api');
    expect(snapshot.currency).toBe('EUR');
    expect(snapshot.metrics).toHaveLength(3);
    expect(snapshot.ads).toHaveLength(2);
    expect(snapshot.ads.find((a) => a.adId === '120210000000000001')?.thumbnailUrl).toBe('https://example.com/t.jpg');
    expect(snapshot.ads.find((a) => a.adId === '120210000000000002')?.name).toBe('Static - Testimonial Kundin');
    expect(snapshot.metrics.map((m) => `${m.adId}|${m.date}`)).toEqual([
      '120210000000000001|2026-12-01',
      '120210000000000001|2026-12-02',
      '120210000000000002|2026-12-01',
    ]);
  });

  it('rejects duplicate ad-day rows', () => {
    expect(() => buildApiSnapshot([], [rows[0]!, rows[0]!], purchase)).toThrow(/Doppelte/);
  });
});

describe('summarizeActionTypes', () => {
  it('lists all action types with counts and values', () => {
    const summary = summarizeActionTypes(rows);
    const byType = Object.fromEntries(summary.map((s) => [s.actionType, s]));
    expect(byType.video_view).toMatchObject({ count: 1602, rows: 2 });
    expect(byType.omni_purchase).toMatchObject({ count: 3, value: 194.7, rows: 2 });
    expect(summary[0]!.actionType).toBe('video_view');
  });
});

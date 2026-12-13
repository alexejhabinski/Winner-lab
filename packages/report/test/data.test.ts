import { describe, expect, it } from 'vitest';
import type { AccountSnapshot } from '@winner-lab/meta';
import { parseAccountConfig, type AccountConfig } from '../src/config';
import { snapshotFromCsv, snapshotFromJson, toEngineInput } from '../src/data';
import { formatDataIssue } from '../src/i18n/de';

const ad = (adId: string, name: string) => ({
  adId,
  name,
  status: null,
  thumbnailUrl: null,
  campaignName: null,
  adsetName: null,
  startedAt: null,
  sourceAdId: null,
});

const snapshot: AccountSnapshot = {
  source: 'csv',
  currency: 'EUR',
  ads: [ad('1', 'Eltern'), ad('2', 'Iteration')],
  metrics: [
    {
      adId: '1',
      date: '2026-12-07',
      spend: 10,
      impressions: 1000,
      reach: 900,
      views3s: 0,
      thruplays: 0,
      outboundClicks: 10,
      conversions: 1,
      conversionValue: null,
    },
  ],
};

function config(extra: Partial<AccountConfig> = {}) {
  const parsed = parseAccountConfig({ name: 'Kunde', rules: { targetCpa: 40 }, ...extra });
  if (!parsed.ok) throw new Error('invalid test config');
  return parsed;
}

describe('snapshotFromJson', () => {
  it('accepts the spike output shape { snapshot }', () => {
    const result = snapshotFromJson({ snapshot, rows: 1 });
    expect(result.ok).toBe(true);
  });

  it('accepts the snapshot itself (import:csv --out)', () => {
    const result = snapshotFromJson(snapshot);
    expect(result.ok && result.snapshot.ads).toHaveLength(2);
  });

  it('rejects files without ads and metrics', () => {
    expect(snapshotFromJson({ foo: 1 })).toEqual({ ok: false, errors: [{ code: 'invalid_snapshot' }] });
    expect(snapshotFromJson(null)).toEqual({ ok: false, errors: [{ code: 'invalid_snapshot' }] });
  });
});

describe('snapshotFromCsv', () => {
  it('wraps CSV errors as data issues with German text', () => {
    const { config: c } = config();
    const result = snapshotFromCsv('', c);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toEqual({ code: 'csv', issue: { code: 'empty_file', severity: 'error' } });
    expect(formatDataIssue(result.errors[0]!)).not.toBe('');
  });
});

describe('toEngineInput', () => {
  it('maps parents from the config and marks them as known', () => {
    const { config: c, rules } = config({ parents: { '2': '1' } });
    const input = toEngineInput(snapshot, c, rules, '2026-W50');
    expect(input.parentsKnown).toBe(true);
    expect(input.ads).toEqual([
      { adId: '1', name: 'Eltern', parentAdId: null },
      { adId: '2', name: 'Iteration', parentAdId: '1' },
    ]);
    expect(input.metrics[0]).toEqual({
      adId: '1',
      date: '2026-12-07',
      spend: 10,
      impressions: 1000,
      views3s: 0,
      thruplays: 0,
      outboundClicks: 10,
      conversions: 1,
    });
  });

  it('marks parents as unknown when the config has none', () => {
    const { config: c, rules } = config();
    expect(toEngineInput(snapshot, c, rules, '2026-W50').parentsKnown).toBe(false);
  });

  it('treats an empty parents object as known (no iterations)', () => {
    const { config: c, rules } = config({ parents: {} });
    const input = toEngineInput(snapshot, c, rules, '2026-W50');
    expect(input.parentsKnown).toBe(true);
    expect(input.ads.every((a) => a.parentAdId === null)).toBe(true);
  });
});

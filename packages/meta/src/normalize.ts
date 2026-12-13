/**
 * Maps raw Meta API responses to the channel-neutral shapes in types.ts.
 */
import type { RawActionStat, RawAd, RawInsightsRow } from './client';
import { VIEWS_3S_ACTION_TYPE } from './fields';
import type { AccountSnapshot, AdDailyMetrics, AdInfo, ConversionConfig } from './types';

export class NormalizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NormalizeError';
  }
}

/** Rounds sums of decimal strings to avoid float noise like 194.70000000000002. */
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

function parseNumber(value: string | undefined, field: string, context: string): number {
  if (value === undefined || value === '') return 0;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    throw new NormalizeError(`${context}: Feld ${field} hat ungültigen Wert "${value}".`);
  }
  return n;
}

/** Sums the default-window `value` of all entries, optionally filtered by action_type. */
function sumActions(
  stats: RawActionStat[] | undefined,
  field: string,
  context: string,
  actionType?: string,
): { total: number; found: boolean } {
  let total = 0;
  let found = false;
  for (const stat of stats ?? []) {
    if (actionType !== undefined && stat.action_type !== actionType) continue;
    found = true;
    total += parseNumber(stat.value, `${field}[${stat.action_type}]`, context);
  }
  return { total: round6(total), found };
}

export function normalizeInsightsRow(row: RawInsightsRow, conversion: ConversionConfig): AdDailyMetrics {
  const context = `Insights-Zeile Ad ${row.ad_id ?? '?'} am ${row.date_start ?? '?'}`;
  if (!row.ad_id) throw new NormalizeError(`${context}: ad_id fehlt.`);
  if (!row.date_start) throw new NormalizeError(`${context}: date_start fehlt.`);
  if (row.date_stop && row.date_stop !== row.date_start) {
    throw new NormalizeError(`${context}: Zeile umfasst mehrere Tage (${row.date_start} bis ${row.date_stop}). time_increment=1 fehlt?`);
  }

  const conversionValue = sumActions(row.action_values, 'action_values', context, conversion.actionType);

  return {
    adId: row.ad_id,
    date: row.date_start,
    spend: parseNumber(row.spend, 'spend', context),
    impressions: parseNumber(row.impressions, 'impressions', context),
    reach: parseNumber(row.reach, 'reach', context),
    views3s: sumActions(row.actions, 'actions', context, VIEWS_3S_ACTION_TYPE).total,
    // Dedicated list fields: sum all entries, independent of the action_type label.
    thruplays: sumActions(row.video_thruplay_watched_actions, 'video_thruplay_watched_actions', context).total,
    outboundClicks: sumActions(row.outbound_clicks, 'outbound_clicks', context).total,
    conversions: sumActions(row.actions, 'actions', context, conversion.actionType).total,
    conversionValue: conversionValue.found ? conversionValue.total : null,
  };
}

export function normalizeAd(ad: RawAd): AdInfo {
  return {
    adId: ad.id,
    name: ad.name ?? ad.id,
    status: ad.effective_status ?? null,
    thumbnailUrl: ad.creative?.thumbnail_url ?? null,
    campaignName: ad.campaign?.name ?? null,
    adsetName: ad.adset?.name ?? null,
    startedAt: ad.created_time ?? null,
    sourceAdId: ad.source_ad_id ?? null,
  };
}

/**
 * Builds a snapshot. Ads that only appear in insights (e.g. deleted ads)
 * get a minimal AdInfo from the insights row so no metrics are dropped.
 */
export function buildApiSnapshot(
  rawAds: RawAd[],
  rawInsights: RawInsightsRow[],
  conversion: ConversionConfig,
): AccountSnapshot {
  const ads = new Map<string, AdInfo>();
  for (const raw of rawAds) ads.set(raw.id, normalizeAd(raw));

  const metrics: AdDailyMetrics[] = [];
  const seen = new Set<string>();
  let currency: string | null = null;
  for (const row of rawInsights) {
    const m = normalizeInsightsRow(row, conversion);
    const key = `${m.adId}|${m.date}`;
    if (seen.has(key)) throw new NormalizeError(`Doppelte Insights-Zeile für Ad ${m.adId} am ${m.date}.`);
    seen.add(key);
    metrics.push(m);
    currency ??= row.account_currency ?? null;
    if (!ads.has(m.adId)) {
      ads.set(m.adId, {
        adId: m.adId,
        name: row.ad_name ?? m.adId,
        status: null,
        thumbnailUrl: null,
        campaignName: row.campaign_name ?? null,
        adsetName: row.adset_name ?? null,
        startedAt: null,
        sourceAdId: null,
      });
    }
  }
  metrics.sort((a, b) => (a.adId === b.adId ? a.date.localeCompare(b.date) : a.adId.localeCompare(b.adId)));
  return { source: 'api', currency, ads: [...ads.values()], metrics };
}

export interface ActionTypeSummary {
  actionType: string;
  /** Sum of `actions` values for this type over all rows. */
  count: number;
  /** Sum of `action_values` for this type, if any. */
  value: number | null;
  /** Number of ad-day rows where this type appears. */
  rows: number;
}

/**
 * Lists every action_type that occurs in the insights rows. The spike uses
 * this to pick the right conversion action type per customer and to check
 * whether `video_view` (3-second plays) is reported at ad level.
 */
export function summarizeActionTypes(rows: RawInsightsRow[]): ActionTypeSummary[] {
  const map = new Map<string, ActionTypeSummary>();
  for (const row of rows) {
    for (const stat of row.actions ?? []) {
      const entry = map.get(stat.action_type) ?? { actionType: stat.action_type, count: 0, value: null, rows: 0 };
      entry.count = round6(entry.count + (Number(stat.value) || 0));
      entry.rows += 1;
      map.set(stat.action_type, entry);
    }
    for (const stat of row.action_values ?? []) {
      const entry = map.get(stat.action_type) ?? { actionType: stat.action_type, count: 0, value: null, rows: 0 };
      entry.value = round6((entry.value ?? 0) + (Number(stat.value) || 0));
      map.set(stat.action_type, entry);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

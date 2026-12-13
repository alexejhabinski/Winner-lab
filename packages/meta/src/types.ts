/**
 * Channel-neutral shapes that match the tables `ads` and `ad_metrics_daily`
 * in docs/plan.md section 8. Both the Meta API client and the CSV import
 * produce exactly these shapes, so the engine never sees the source.
 */

/** One row per ad and day. Dates are YYYY-MM-DD in the ad account time zone. */
export interface AdDailyMetrics {
  adId: string;
  date: string;
  /** Spend in the ad account currency. */
  spend: number;
  impressions: number;
  /** Daily reach. Not additive across days, never sum it for a week. */
  reach: number;
  views3s: number;
  thruplays: number;
  outboundClicks: number;
  /** Conversions for the target event configured for the ad account. */
  conversions: number;
  /** Conversion value for the target event, null if the source has none. */
  conversionValue: number | null;
}

export interface AdInfo {
  adId: string;
  name: string;
  /** Delivery status as reported by the source, e.g. ACTIVE or PAUSED. */
  status: string | null;
  thumbnailUrl: string | null;
  campaignName: string | null;
  adsetName: string | null;
  /** ISO timestamp when the ad was created (API) or first seen (CSV). */
  startedAt: string | null;
  /** Meta's source ad if the ad was duplicated from another ad (API only). */
  sourceAdId: string | null;
}

export type DataSource = 'api' | 'csv';

export interface AccountSnapshot {
  source: DataSource;
  currency: string | null;
  ads: AdInfo[];
  metrics: AdDailyMetrics[];
}

/** Target event of an ad account, see `ad_accounts.target_event`. */
export interface ConversionConfig {
  /**
   * Exact Meta action_type to count as conversion, e.g. `omni_purchase`,
   * `lead` or `offsite_conversion.custom.<id>`. Pick it per customer from
   * the action types the spike script lists.
   */
  actionType: string;
}

/**
 * Meta Marketing API facts used by the client.
 *
 * Verified on 13.12.2026. developers.facebook.com is not reachable from the
 * build container, so the facts below come from Meta's own generated sources:
 *
 * - facebook-nodejs-business-sdk 27.0.0 (npm, published 19.11.2026):
 *   `FacebookAdsApi.VERSION` returns 'v27.0'; field list in
 *   src/objects/ads-insights.js.
 * - github.com/facebook/facebook-business-sdk-codegen, api_specs/specs
 *   (commit of 11.12.2026): AdsInsights.json (field types), AdAccount.json
 *   (insights params), Ad.json, AdCreative.json, enum_types.json.
 * - Meta Ads MCP field catalog (ads_get_field_context) as cross-check for
 *   metric meaning: `omni_purchase` = "Purchases", `lead` = "Leads",
 *   `video_thruplay_watched_actions` = "ThruPlays", `outbound_clicks` =
 *   "Outbound clicks".
 *
 * Details and open points: docs/phase0.md.
 */

export const META_GRAPH_HOST = 'graph.facebook.com';
export const META_API_VERSION_DEFAULT = 'v27.0';

/**
 * Insights fields for level=ad, time_increment=1.
 * Types per AdsInsights.json: spend, impressions, reach are strings;
 * actions, action_values, outbound_clicks, video_thruplay_watched_actions
 * are list<AdsActionStats> ({ action_type, value } plus window keys).
 */
export const INSIGHTS_FIELDS = [
  'ad_id',
  'ad_name',
  'adset_name',
  'campaign_name',
  'account_currency',
  'date_start',
  'date_stop',
  'spend',
  'impressions',
  'reach',
  'actions',
  'action_values',
  'outbound_clicks',
  'video_thruplay_watched_actions',
] as const;

/**
 * Ad fields (Ad.json, AdCreative.json). `source_ad_id` is the ad this ad
 * was copied from; a hint for parent detection, not a replacement for the
 * Parent-Ad tag.
 */
export const AD_FIELDS =
  'id,name,effective_status,created_time,source_ad_id,campaign{name},adset{name},creative{thumbnail_url}';

/**
 * 3-second video plays are not a dedicated insights field in v27.0 (no
 * `video_3_sec_watched_actions` in AdsInsights.json). They are reported as
 * an entry of `actions` with this action_type.
 * UNVERIFIZIERT: only confirmed by third-party connector docs (Fivetran),
 * not by a Meta page. The spike script reports whether this action type
 * shows up at ad level; compare the number with Ads Manager.
 */
export const VIEWS_3S_ACTION_TYPE = 'video_view';

/** Conversion presets per target event. Custom conversions are configured per account. */
export const CONVERSION_ACTION_TYPE_PRESETS: Record<string, string | undefined> = {
  // Meta Ads MCP: display name "Purchases", alias "actions:omni_purchase".
  purchase: 'omni_purchase',
  // Meta Ads MCP: display name "Leads", alias "actions:lead".
  lead: 'lead',
  // UNVERIFIZIERT: trial, install and registration action types are picked
  // per customer from the spike output until confirmed.
  trial: undefined,
  install: undefined,
};

/**
 * Graph API error codes that mean throttling. Codes 4, 17, 32, 613 are
 * app/user/page level limits, 80000 to 80014 are Business Use Case limits
 * (80000 = ads insights). Source: Meta rate limiting docs via web search
 * snippets, see docs/phase0.md.
 */
export const RATE_LIMIT_ERROR_CODES = new Set([4, 17, 32, 613, 80000, 80001, 80002, 80003, 80004, 80005, 80006, 80008, 80009, 80014]);

/** Response headers that carry quota usage. Logged by the spike for analysis. */
export const USAGE_HEADER_PATTERN = /usage|throttle/i;

/**
 * Turns the three data sources into engine input. The functions here are
 * pure; reading files and calling the API happens in the CLI.
 */
import type { AdMeta, DailyMetric, EngineInput, RuleSet } from '@winner-lab/engine';
import { importAdsManagerCsv, type AccountSnapshot, type CsvIssue } from '@winner-lab/meta';
import type { AccountConfig } from './config';

export type SourceKind = 'csv' | 'snapshot' | 'api';

/** Data problems as code plus parameters; i18n/de.ts turns them into text. */
export type DataIssue = { code: 'csv'; issue: CsvIssue } | { code: 'invalid_snapshot' };

export type SnapshotResult = { ok: true; snapshot: AccountSnapshot; warnings: DataIssue[] } | { ok: false; errors: DataIssue[] };

const csvIssue = (issue: CsvIssue): DataIssue => ({ code: 'csv', issue });

export function snapshotFromCsv(content: string, config: AccountConfig): SnapshotResult {
  const result = importAdsManagerCsv(content, {
    conversionColumn: config.csv?.conversionColumn,
    conversionValueColumn: config.csv?.conversionValueColumn,
    decimalSeparator: config.csv?.decimalSeparator ?? 'auto',
  });
  if (!result.ok) return { ok: false, errors: result.errors.map(csvIssue) };
  return { ok: true, snapshot: result.snapshot, warnings: result.warnings.map(csvIssue) };
}

/** Accepts the JSON written by `spike:meta --out` ({ snapshot }) or `import:csv --out` (the snapshot itself). */
export function snapshotFromJson(raw: unknown): SnapshotResult {
  const candidate = (raw as { snapshot?: unknown })?.snapshot ?? raw;
  const s = candidate as Partial<AccountSnapshot>;
  if (!s || !Array.isArray(s.metrics) || !Array.isArray(s.ads)) {
    return { ok: false, errors: [{ code: 'invalid_snapshot' }] };
  }
  return { ok: true, snapshot: s as AccountSnapshot, warnings: [] };
}

/**
 * Parents come only from the account config.
 * UNVERIFIZIERT: A9 in docs/rules.md, whether Meta's source ad of a duplicate
 * (AdInfo.sourceAdId) should count as parent by default.
 */
export function toEngineInput(snapshot: AccountSnapshot, config: AccountConfig, rules: RuleSet, week: string): EngineInput {
  const parents = config.parents;
  const ads: AdMeta[] = snapshot.ads.map((a) => ({ adId: a.adId, name: a.name, parentAdId: parents?.[a.adId] ?? null }));
  const metrics: DailyMetric[] = snapshot.metrics.map((m) => ({
    adId: m.adId,
    date: m.date,
    spend: m.spend,
    impressions: m.impressions,
    views3s: m.views3s,
    thruplays: m.thruplays,
    outboundClicks: m.outboundClicks,
    conversions: m.conversions,
  }));
  return { week, ads, metrics, rules, parentsKnown: parents !== undefined };
}

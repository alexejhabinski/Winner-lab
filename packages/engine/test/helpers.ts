import type { RuleContext } from '../src/checks';
import { addDays } from '../src/dates';
import { resolveRules } from '../src/rules';
import { AdSeries, toCents, type Totals } from '../src/series';
import type { AdMeta, DailyMetric, EngineInput, RuleSet } from '../src/types';

/** Evaluated week in most tests: Monday 07.12.2026 to Sunday 13.12.2026. */
export const WEEK = '2026-W50';
export const AS_OF = '2026-12-13';
export const WEEK_START = '2026-12-07';

export function rules(overrides: Partial<RuleSet> = {}): RuleSet {
  const result = resolveRules({ targetCpa: 40, ...overrides });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.rules;
}

export function ctx(overrides: Partial<RuleSet> = {}, asOf = AS_OF): RuleContext {
  const r = rules(overrides);
  return { rules: r, targetCents: toCents(r.targetCpa), asOf };
}

export interface DaySpec {
  spend?: number;
  impressions?: number;
  views3s?: number;
  thruplays?: number;
  clicks?: number;
  conv?: number;
}

export function repeat(n: number, spec: DaySpec): DaySpec[] {
  return Array.from({ length: n }, () => ({ ...spec }));
}

/** Consecutive days starting at `start`. Defaults: 1000 impressions, 10 clicks, no video. */
export function days(adId: string, start: string, specs: DaySpec[]): DailyMetric[] {
  return specs.map((s, i) => ({
    adId,
    date: addDays(start, i),
    spend: s.spend ?? 0,
    impressions: s.impressions ?? 1000,
    views3s: s.views3s ?? 0,
    thruplays: s.thruplays ?? 0,
    outboundClicks: s.clicks ?? 10,
    conversions: s.conv ?? 0,
  }));
}

/** Days that end on `end` (inclusive). */
export function daysEndingOn(adId: string, end: string, specs: DaySpec[]): DailyMetric[] {
  return days(adId, addDays(end, -(specs.length - 1)), specs);
}

export function series(adId: string, metrics: DailyMetric[]): AdSeries {
  return new AdSeries(adId, metrics);
}

export function totals(t: Partial<Totals> & { spend?: number }): Totals {
  return {
    spendCents: toCents(t.spend ?? 0),
    impressions: t.impressions ?? 0,
    views3s: t.views3s ?? 0,
    thruplays: t.thruplays ?? 0,
    outboundClicks: t.outboundClicks ?? 0,
    conversions: t.conversions ?? 0,
    activeDays: t.activeDays ?? 0,
  };
}

export function input(metrics: DailyMetric[], options: Partial<Omit<EngineInput, 'metrics'>> = {}): EngineInput {
  const ids = [...new Set(metrics.map((m) => m.adId))];
  const ads: AdMeta[] = options.ads ?? ids.map((id) => ({ adId: id, name: `Ad ${id}` }));
  return {
    week: options.week ?? WEEK,
    ads,
    metrics,
    rules: options.rules ?? rules(),
    parentsKnown: options.parentsKnown ?? true,
  };
}

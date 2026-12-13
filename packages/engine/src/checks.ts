/**
 * One pure function per rule from docs/plan.md 6.2. Each returns the facts
 * for the reason if the rule fires, otherwise null. Money in cents.
 */
import { addDays, diffDays } from './dates';
import { AdSeries, cpaCents, ctr, hookRate, type Totals } from './series';
import type { FatigueSignal, RuleSet } from './types';

/** Tolerance for comparisons with non-integer multipliers. */
const EPS = 1e-9;

export interface RuleContext {
  rules: RuleSet;
  targetCents: number;
  /** Evaluation day, the Sunday of the evaluated week. */
  asOf: string;
}

export const multipleOfTarget = (ctx: RuleContext, multiplier: number): number => Math.round(ctx.targetCents * multiplier);

export const testBudgetCents = (ctx: RuleContext): number => multipleOfTarget(ctx, ctx.rules.testBudgetMultiplier);

/** CPA <= limit, written without division: spend <= limit x conversions. */
function cpaAtMost(t: Totals, limitCents: number): boolean {
  return t.conversions > 0 && t.spendCents <= limitCents * t.conversions + EPS;
}

/** Stoppen: kein Ergebnis. Spend >= 3x target CPA and no conversion. */
export function checkKillNoResult(total: Totals, ctx: RuleContext): { spendCents: number; thresholdCents: number } | null {
  const thresholdCents = multipleOfTarget(ctx, ctx.rules.killNoResultMultiplier);
  return total.conversions === 0 && total.spendCents >= thresholdCents ? { spendCents: total.spendCents, thresholdCents } : null;
}

/** Stoppen: zu teuer. Full test budget spent and CPA > 2x target CPA. */
export function checkKillTooExpensive(total: Totals, ctx: RuleContext): { cpaCents: number | null } | null {
  if (total.spendCents < testBudgetCents(ctx)) return null;
  const limit = ctx.targetCents * ctx.rules.killExpensiveMultiplier;
  return cpaAtMost(total, limit) ? null : { cpaCents: cpaCents(total) };
}

/**
 * Stoppen: Verschlechterung. CPA of the week above target and worse than the
 * week before. Only for ads that finished their test budget, spent at least
 * the minimum in the week and ran in the previous week.
 */
export function checkKillDeterioration(
  total: Totals,
  week: Totals,
  previousWeek: Totals,
  ctx: RuleContext,
): { weekCpaCents: number | null; prevCpaCents: number | null } | null {
  if (total.spendCents < testBudgetCents(ctx)) return null;
  if (week.spendCents < multipleOfTarget(ctx, ctx.rules.deteriorationMinWeekSpendMultiplier)) return null;
  if (week.spendCents === 0 || previousWeek.spendCents === 0) return null;
  if (cpaAtMost(week, ctx.targetCents)) return null;
  const weekCpa = cpaCents(week) ?? Number.POSITIVE_INFINITY;
  const prevCpa = cpaCents(previousWeek) ?? Number.POSITIVE_INFINITY;
  if (!(weekCpa > prevCpa + EPS)) return null;
  return { weekCpaCents: cpaCents(week), prevCpaCents: cpaCents(previousWeek) };
}

/** Gewinner: at least 3 conversions at CPA <= target CPA. */
export function checkWinner(total: Totals, ctx: RuleContext): { conversions: number; cpaCents: number } | null {
  if (total.conversions < ctx.rules.winnerMinConversions) return null;
  return cpaAtMost(total, ctx.targetCents) ? { conversions: total.conversions, cpaCents: cpaCents(total)! } : null;
}

/** Skalieren: the last N days in target, see RuleSet.scaleMode. */
export function checkScale(series: AdSeries, ctx: RuleContext): { days: number; cpaCents: number } | null {
  const days = ctx.rules.scaleConsecutiveDays;
  for (let i = 0; i < days; i++) {
    const day = series.day(addDays(ctx.asOf, -i));
    if (day.spendCents === 0) return null;
    if (ctx.rules.scaleMode === 'daily' && !cpaAtMost(day, ctx.targetCents)) return null;
  }
  const window = series.window(ctx.asOf, days);
  return cpaAtMost(window, ctx.targetCents) ? { days, cpaCents: cpaCents(window)! } : null;
}

/** Days from the first spend to the evaluation day, both included. */
export function runtimeDays(series: AdSeries, asOf: string): number {
  return series.firstSpendDate === null ? 0 : diffDays(series.firstSpendDate, asOf) + 1;
}

/**
 * Ermüdung: runtime over 14 days and hook rate or CTR of the last 7 days at
 * least 30 % below the ad's own best 7-day value. Hook rate only for ads with
 * 3-second views (videos); statics are judged on CTR alone. Windows with too
 * few impressions are ignored. Returns the metric with the larger drop.
 */
export function detectFatigue(series: AdSeries, ctx: RuleContext, isVideo: boolean): FatigueSignal | null {
  const { fatigueMinRuntimeDays, fatigueWindowDays, fatigueDropShare, fatigueMinWindowImpressions } = ctx.rules;
  const runtime = runtimeDays(series, ctx.asOf);
  if (runtime <= fatigueMinRuntimeDays || series.firstSpendDate === null) return null;

  const last = series.window(ctx.asOf, fatigueWindowDays);
  if (last.impressions < fatigueMinWindowImpressions || last.impressions === 0) return null;

  const metrics: { metric: FatigueSignal['metric']; rate: (t: Totals) => number | null }[] = [{ metric: 'ctr', rate: ctr }];
  if (isVideo) metrics.unshift({ metric: 'hook_rate', rate: hookRate });

  const firstWindowEnd = addDays(series.firstSpendDate, fatigueWindowDays - 1);
  let strongest: FatigueSignal | null = null;
  for (const { metric, rate } of metrics) {
    let best = 0;
    for (let end = firstWindowEnd; end <= ctx.asOf; end = addDays(end, 1)) {
      const w = series.window(end, fatigueWindowDays);
      if (w.impressions < fatigueMinWindowImpressions || w.impressions === 0) continue;
      best = Math.max(best, rate(w) ?? 0);
    }
    const lastRate = rate(last) ?? 0;
    if (best <= 0) continue;
    const drop = (best - lastRate) / best;
    if (drop + EPS >= fatigueDropShare && (strongest === null || drop > strongest.drop)) {
      strongest = { metric, best, last: lastRate, drop, runtimeDays: runtime };
    }
  }
  return strongest;
}

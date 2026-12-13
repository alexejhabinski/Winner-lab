/**
 * Weekly evaluation: applies the rules in a fixed order per ad and builds
 * the week summary. Order (first match wins), see docs/rules.md:
 *
 *   1. tracking guard          -> insufficient_data
 *   2. kill: no result         -> kill
 *   3. kill: too expensive     -> kill
 *   4. kill: deterioration     -> kill
 *   5. winner + fatigue        -> iterate
 *   6. winner + 7 days target  -> scale
 *   7. winner                  -> winner
 *   8. fatigue                 -> fatigue
 *   9. otherwise               -> testing
 *
 * Only ads with spend in the evaluated week get a decision.
 *
 * UNVERIFIZIERT: the column mapping for steps 4 (former winner), 7 and 8
 * and the fallback in step 9 are assumptions A5 to A8 in docs/rules.md.
 */
import {
  checkKillDeterioration,
  checkKillNoResult,
  checkKillTooExpensive,
  checkScale,
  checkWinner,
  detectFatigue,
  runtimeDays,
  testBudgetCents,
  type RuleContext,
} from './checks';
import { addDays, parseIsoWeek } from './dates';
import { AdSeries, cpaCents, ctr, fromCents, hookRate, toCents, type Totals } from './series';
import type {
  AdMeta,
  BoardColumn,
  DailyMetric,
  Decision,
  EngineInput,
  EngineResult,
  EngineWarning,
  MixStatus,
  Reason,
  RuleKey,
  Status,
  WeekSummary,
} from './types';

export const STATUS_COLUMN: Record<Status, BoardColumn> = {
  kill: 'stop',
  fatigue: 'stop',
  scale: 'scale',
  iterate: 'iterate',
  winner: 'test',
  testing: 'test',
  insufficient_data: 'unrated',
};

const money = (cents: number | null): number | null => (cents === null ? null : Math.round(cents) / 100);

interface AdContext extends RuleContext {
  weekStart: string;
  previousStart: string;
  previousEnd: string;
  trackingSuspect: boolean;
}

export function evaluateAd(meta: AdMeta, series: AdSeries, ctx: AdContext): Decision | null {
  const week = series.totals(ctx.weekStart, ctx.asOf);
  if (week.spendCents === 0) return null;

  const total = series.totals(null, ctx.asOf);
  const previous = series.totals(ctx.previousStart, ctx.previousEnd);
  const isVideo = total.views3s > 0;
  const lastWindow = series.window(ctx.asOf, ctx.rules.fatigueWindowDays);
  const target = fromCents(ctx.targetCents);
  const budgetCents = testBudgetCents(ctx);

  const decide = (status: Status, ruleKey: RuleKey, reason: Reason, isWinner: boolean): Decision => ({
    adId: meta.adId,
    adName: meta.name,
    status,
    column: STATUS_COLUMN[status],
    ruleKey,
    reason,
    isWinner,
    kpis: {
      spendTotal: fromCents(total.spendCents),
      conversionsTotal: total.conversions,
      cpaTotal: money(cpaCents(total)),
      spendWeek: fromCents(week.spendCents),
      conversionsWeek: week.conversions,
      cpaWeek: money(cpaCents(week)),
      hookRate7d: isVideo ? hookRate(lastWindow) : null,
      ctr7d: ctr(lastWindow),
      isVideo,
      runtimeDays: runtimeDays(series, ctx.asOf),
      testBudgetShare: budgetCents > 0 ? total.spendCents / budgetCents : 0,
    },
  });

  const winner = checkWinner(total, ctx);

  if (ctx.trackingSuspect) {
    return decide('insufficient_data', 'tracking_guard', { key: 'tracking_guard', days: ctx.rules.trackingGuardDays }, false);
  }

  const noResult = checkKillNoResult(total, ctx);
  if (noResult) {
    return decide(
      'kill',
      'kill_no_result',
      {
        key: 'kill_no_result',
        spend: fromCents(noResult.spendCents),
        threshold: fromCents(noResult.thresholdCents),
        multiplier: ctx.rules.killNoResultMultiplier,
      },
      false,
    );
  }

  const tooExpensive = checkKillTooExpensive(total, ctx);
  if (tooExpensive) {
    return decide(
      'kill',
      'kill_too_expensive',
      { key: 'kill_too_expensive', cpa: money(tooExpensive.cpaCents), targetCpa: target, multiplier: ctx.rules.killExpensiveMultiplier },
      false,
    );
  }

  const deterioration = checkKillDeterioration(total, week, previous, ctx);
  if (deterioration) {
    return decide(
      'kill',
      'kill_deterioration',
      {
        key: 'kill_deterioration',
        weekCpa: money(deterioration.weekCpaCents),
        prevCpa: money(deterioration.prevCpaCents),
        targetCpa: target,
        wasWinner: winner !== null,
      },
      winner !== null,
    );
  }

  const fatigue = detectFatigue(series, ctx, isVideo);

  if (winner) {
    if (fatigue) return decide('iterate', 'fatigue', { key: 'iterate', fatigue }, true);
    const scale = checkScale(series, ctx);
    if (scale) {
      return decide('scale', 'scale', { key: 'scale', days: scale.days, cpa: money(scale.cpaCents)!, targetCpa: target }, true);
    }
    return decide(
      'winner',
      'winner',
      {
        key: 'winner',
        conversions: winner.conversions,
        cpa: money(winner.cpaCents)!,
        targetCpa: target,
        scaleDays: ctx.rules.scaleConsecutiveDays,
      },
      true,
    );
  }

  if (fatigue) return decide('fatigue', 'fatigue', { key: 'fatigue', fatigue }, false);

  if (total.spendCents < budgetCents) {
    return decide(
      'testing',
      'test_budget',
      {
        key: 'testing_in_budget',
        spend: fromCents(total.spendCents),
        budget: fromCents(budgetCents),
        share: total.spendCents / budgetCents,
        conversions: total.conversions,
      },
      false,
    );
  }
  return decide(
    'testing',
    'test_budget',
    {
      key: 'testing_budget_used',
      spend: fromCents(total.spendCents),
      conversions: total.conversions,
      cpa: money(cpaCents(total)),
      targetCpa: target,
      winnerMinConversions: ctx.rules.winnerMinConversions,
    },
    false,
  );
}

function sumAll(seriesList: AdSeries[], from: string, to: string): Totals {
  const t: Totals = { spendCents: 0, impressions: 0, views3s: 0, thruplays: 0, outboundClicks: 0, conversions: 0, activeDays: 0 };
  for (const s of seriesList) {
    const w = s.totals(from, to);
    t.spendCents += w.spendCents;
    t.impressions += w.impressions;
    t.views3s += w.views3s;
    t.thruplays += w.thruplays;
    t.outboundClicks += w.outboundClicks;
    t.conversions += w.conversions;
    t.activeDays += w.activeDays;
  }
  return t;
}

export function mixStatus(share: number | null, min: number, max: number, parentsKnown: boolean, newAds: number): MixStatus {
  if (!parentsKnown) return 'unknown';
  if (newAds === 0 || share === null) return 'no_new_ads';
  if (share < min - 1e-9) return 'below';
  if (share > max + 1e-9) return 'above';
  return 'within';
}

/** Sort order inside the board columns. */
function compareDecisions(a: Decision, b: Decision): number {
  if (a.column !== b.column) return 0;
  switch (a.column) {
    case 'scale':
      return (a.kpis.cpaTotal ?? Infinity) - (b.kpis.cpaTotal ?? Infinity);
    case 'test':
      if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
      return b.kpis.testBudgetShare - a.kpis.testBudgetShare;
    default:
      return b.kpis.spendTotal - a.kpis.spendTotal;
  }
}

const COLUMN_ORDER: BoardColumn[] = ['stop', 'scale', 'iterate', 'test', 'unrated'];

export function evaluateWeek(input: EngineInput): EngineResult {
  const week = parseIsoWeek(input.week);
  const asOf = week.end;
  const previousStart = addDays(week.start, -7);
  const previousEnd = addDays(week.start, -1);
  const { rules } = input;
  const targetCents = toCents(rules.targetCpa);

  const byAd = new Map<string, DailyMetric[]>();
  for (const m of input.metrics) {
    if (m.date > asOf) continue;
    const list = byAd.get(m.adId) ?? [];
    list.push(m);
    byAd.set(m.adId, list);
  }
  const metaById = new Map(input.ads.map((a) => [a.adId, a]));
  const seriesList = [...byAd.entries()].map(([adId, list]) => new AdSeries(adId, list));

  const dates = [...byAd.values()].flat().map((m) => m.date).sort();
  const dataRange = dates.length > 0 ? { from: dates[0]!, to: dates.at(-1)! } : null;

  const warnings: EngineWarning[] = [];
  if (!dataRange || dataRange.to < week.start) warnings.push({ code: 'no_data_in_week', week: week.label });
  else if (dataRange.to < asOf) warnings.push({ code: 'data_incomplete', lastDate: dataRange.to, weekEnd: asOf });

  const guardWindow = sumAll(seriesList, addDays(asOf, -(rules.trackingGuardDays - 1)), asOf);
  const trackingSuspect = rules.trackingGuard && guardWindow.spendCents > 0 && guardWindow.conversions === 0;
  if (trackingSuspect) warnings.push({ code: 'tracking_suspect', days: rules.trackingGuardDays });
  if (!input.parentsKnown) warnings.push({ code: 'parents_unknown' });

  const ctx: AdContext = { rules, targetCents, asOf, weekStart: week.start, previousStart, previousEnd, trackingSuspect };
  const decisions: Decision[] = [];
  let inactiveAds = 0;
  let newAds = 0;
  let iterations = 0;
  for (const series of seriesList) {
    const meta = metaById.get(series.adId) ?? { adId: series.adId, name: series.adId };
    const decision = evaluateAd(meta, series, ctx);
    if (!decision) {
      inactiveAds++;
      continue;
    }
    decisions.push(decision);
    if (series.firstSpendDate !== null && series.firstSpendDate >= week.start) {
      newAds++;
      if (meta.parentAdId) iterations++;
    }
  }
  decisions.sort((a, b) => COLUMN_ORDER.indexOf(a.column) - COLUMN_ORDER.indexOf(b.column) || compareDecisions(a, b) || a.adName.localeCompare(b.adName));

  const weekTotals = sumAll(seriesList, week.start, asOf);
  const newConcepts = newAds - iterations;
  const share = input.parentsKnown && newAds > 0 ? newConcepts / newAds : null;
  const columns: Record<BoardColumn, number> = { stop: 0, scale: 0, iterate: 0, test: 0, unrated: 0 };
  for (const d of decisions) columns[d.column]++;

  const summary: WeekSummary = {
    week: week.label,
    start: week.start,
    end: asOf,
    spend: fromCents(weekTotals.spendCents),
    conversions: weekTotals.conversions,
    cpa: money(cpaCents(weekTotals)),
    targetCpa: rules.targetCpa,
    cpaOnTarget: weekTotals.conversions > 0 ? weekTotals.spendCents <= targetCents * weekTotals.conversions : weekTotals.spendCents > 0 ? false : null,
    newAds,
    newConcepts: input.parentsKnown ? newConcepts : 0,
    iterations: input.parentsKnown ? iterations : 0,
    newConceptShare: share,
    mixStatus: mixStatus(share, rules.newConceptShareMin, rules.newConceptShareMax, input.parentsKnown, newAds),
    newConceptShareMin: rules.newConceptShareMin,
    newConceptShareMax: rules.newConceptShareMax,
    activeAds: decisions.length,
    inactiveAds,
    columns,
  };

  return { summary, decisions, warnings, dataRange };
}

/**
 * Engine input and output types. The engine is pure: no network, files,
 * database or clock. Everything it needs comes in through EngineInput.
 */

/** One ad on one day. Structurally identical to AdDailyMetrics in @winner-lab/meta. */
export interface DailyMetric {
  adId: string;
  /** YYYY-MM-DD in the ad account time zone. */
  date: string;
  /** Spend in the account currency. */
  spend: number;
  impressions: number;
  views3s: number;
  thruplays: number;
  outboundClicks: number;
  conversions: number;
}

export interface AdMeta {
  adId: string;
  name: string;
  /** Set if the ad is an iteration of another ad (Parent-Ad tag). */
  parentAdId?: string | null;
}

export interface RuleSet {
  /** Target CPA in the account currency. Required, per customer. */
  targetCpa: number;
  /** Test budget per ad = multiplier x target CPA. */
  testBudgetMultiplier: number;
  /** Kill if spend >= multiplier x target CPA without any conversion. */
  killNoResultMultiplier: number;
  /** Kill if CPA > multiplier x target CPA after the full test budget. */
  killExpensiveMultiplier: number;
  /**
   * Deterioration kill only if the ad spent at least this multiple of the
   * target CPA in the evaluated week. Guards against kills on tiny spend.
   */
  deteriorationMinWeekSpendMultiplier: number;
  /** Winner needs at least this many conversions at CPA <= target. */
  winnerMinConversions: number;
  /** Scale after this many consecutive days in target. */
  scaleConsecutiveDays: number;
  /**
   * aggregate: ad delivered on every one of the days and the CPA over those
   * days is <= target. daily: every single day has CPA <= target.
   */
  scaleMode: 'aggregate' | 'daily';
  /** Fatigue only after more than this many days since the first spend. */
  fatigueMinRuntimeDays: number;
  /** Length of the rolling window for "last N days" and the best value. */
  fatigueWindowDays: number;
  /** Fatigue if the last window is at least this share below the best window (0.3 = 30 %). */
  fatigueDropShare: number;
  /** Windows with fewer impressions are ignored for fatigue. */
  fatigueMinWindowImpressions: number;
  /** Target band for the share of new concepts among new ads. */
  newConceptShareMin: number;
  newConceptShareMax: number;
  /** If the whole account has no conversion in this many days, rate nothing (tracking check). */
  trackingGuardDays: number;
  trackingGuard: boolean;
}

export interface EngineInput {
  /** ISO week, e.g. "2026-W50" or "2026-50". */
  week: string;
  ads: AdMeta[];
  metrics: DailyMetric[];
  rules: RuleSet;
  /** False if no Parent-Ad information exists yet; the creative mix is then unknown. */
  parentsKnown: boolean;
}

export type Status = 'testing' | 'kill' | 'winner' | 'scale' | 'fatigue' | 'iterate' | 'insufficient_data';

export type RuleKey =
  | 'test_budget'
  | 'kill_no_result'
  | 'kill_too_expensive'
  | 'kill_deterioration'
  | 'winner'
  | 'scale'
  | 'fatigue'
  | 'tracking_guard';

export type BoardColumn = 'stop' | 'scale' | 'iterate' | 'test' | 'unrated';

export interface FatigueSignal {
  metric: 'hook_rate' | 'ctr';
  /** Best rolling-window rate in the available history. */
  best: number;
  /** Rate of the window ending on the evaluation day. */
  last: number;
  /** (best - last) / best */
  drop: number;
  runtimeDays: number;
}

/** Structured reason; the text comes from the i18n catalog. Money in account currency. */
export type Reason =
  | { key: 'testing_in_budget'; spend: number; budget: number; share: number; conversions: number }
  | {
      key: 'testing_budget_used';
      spend: number;
      conversions: number;
      cpa: number | null;
      targetCpa: number;
      winnerMinConversions: number;
    }
  | { key: 'kill_no_result'; spend: number; threshold: number; multiplier: number }
  | { key: 'kill_too_expensive'; cpa: number | null; targetCpa: number; multiplier: number }
  | { key: 'kill_deterioration'; weekCpa: number | null; prevCpa: number | null; targetCpa: number; wasWinner: boolean }
  | { key: 'winner'; conversions: number; cpa: number; targetCpa: number; scaleDays: number }
  | { key: 'scale'; days: number; cpa: number; targetCpa: number }
  | { key: 'iterate'; fatigue: FatigueSignal }
  | { key: 'fatigue'; fatigue: FatigueSignal }
  | { key: 'tracking_guard'; days: number };

export interface DecisionKpis {
  spendTotal: number;
  conversionsTotal: number;
  cpaTotal: number | null;
  spendWeek: number;
  conversionsWeek: number;
  cpaWeek: number | null;
  /** Rates of the last fatigue window (default 7 days) ending on the evaluation day. */
  hookRate7d: number | null;
  ctr7d: number | null;
  isVideo: boolean;
  runtimeDays: number;
  /** Spend total / test budget. */
  testBudgetShare: number;
}

export interface Decision {
  adId: string;
  adName: string;
  status: Status;
  column: BoardColumn;
  ruleKey: RuleKey;
  reason: Reason;
  /** True if the ad meets the winner rule on its total numbers. */
  isWinner: boolean;
  kpis: DecisionKpis;
}

export type MixStatus = 'below' | 'within' | 'above' | 'no_new_ads' | 'unknown';

export interface WeekSummary {
  week: string;
  start: string;
  end: string;
  spend: number;
  conversions: number;
  cpa: number | null;
  targetCpa: number;
  cpaOnTarget: boolean | null;
  newAds: number;
  newConcepts: number;
  iterations: number;
  newConceptShare: number | null;
  mixStatus: MixStatus;
  newConceptShareMin: number;
  newConceptShareMax: number;
  activeAds: number;
  inactiveAds: number;
  columns: Record<BoardColumn, number>;
}

export type EngineWarning =
  | { code: 'data_incomplete'; lastDate: string; weekEnd: string }
  | { code: 'no_data_in_week'; week: string }
  | { code: 'tracking_suspect'; days: number }
  | { code: 'parents_unknown' };

export interface EngineResult {
  summary: WeekSummary;
  decisions: Decision[];
  warnings: EngineWarning[];
  /** First and last date of the metrics the engine saw (up to the week end). */
  dataRange: { from: string; to: string } | null;
}

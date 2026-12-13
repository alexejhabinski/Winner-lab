export * from './types';
export { DEFAULT_RULES, resolveRules } from './rules';
export type { RuleError, RuleResolution } from './rules';
export { addDays, diffDays, isoWeekOf, parseIsoWeek, weeksInIsoYear } from './dates';
export type { IsoWeek } from './dates';
export {
  checkKillDeterioration,
  checkKillNoResult,
  checkKillTooExpensive,
  checkScale,
  checkWinner,
  detectFatigue,
  runtimeDays,
} from './checks';
export type { RuleContext } from './checks';
export { AdSeries, toCents, fromCents, cpaCents, hookRate, ctr } from './series';
export type { Totals } from './series';
export { evaluateWeek, evaluateAd, mixStatus, STATUS_COLUMN } from './evaluate';
export * as de from './i18n/de';

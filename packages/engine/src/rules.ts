/**
 * Start values from docs/plan.md 6.2. Every value can be changed per
 * customer; docs/rules.md explains origin and open assumptions.
 */
import type { RuleSet } from './types';

export const DEFAULT_RULES: Omit<RuleSet, 'targetCpa'> = {
  testBudgetMultiplier: 3,
  killNoResultMultiplier: 3,
  killExpensiveMultiplier: 2,
  // UNVERIFIZIERT: A1 in docs/rules.md, not in the plan; confirm with coaches.
  deteriorationMinWeekSpendMultiplier: 1,
  winnerMinConversions: 3,
  scaleConsecutiveDays: 7,
  // UNVERIFIZIERT: A2, the plan says "7 Tage in Folge CPA höchstens Ziel-CPA"; aggregate vs. daily is open.
  scaleMode: 'aggregate',
  fatigueMinRuntimeDays: 14,
  fatigueWindowDays: 7,
  // UNVERIFIZIERT: 30 % is marked as an assumption in plan 6.2, check in the customer test.
  fatigueDropShare: 0.3,
  // UNVERIFIZIERT: A3, not in the plan; minimum impressions for a meaningful rate.
  fatigueMinWindowImpressions: 1000,
  newConceptShareMin: 0.4,
  newConceptShareMax: 0.5,
  // UNVERIFIZIERT: A4, not in the plan; protects against kills caused by broken tracking.
  trackingGuardDays: 14,
  trackingGuard: true,
};

export interface RuleError {
  field: keyof RuleSet;
  code: 'required' | 'not_positive' | 'not_integer' | 'out_of_range' | 'invalid_value' | 'min_above_max';
}

export type RuleResolution = { ok: true; rules: RuleSet } | { ok: false; errors: RuleError[] };

const POSITIVE: (keyof RuleSet)[] = [
  'targetCpa',
  'testBudgetMultiplier',
  'killNoResultMultiplier',
  'killExpensiveMultiplier',
  'winnerMinConversions',
  'scaleConsecutiveDays',
  'fatigueWindowDays',
  'trackingGuardDays',
];
const NON_NEGATIVE: (keyof RuleSet)[] = ['deteriorationMinWeekSpendMultiplier', 'fatigueMinRuntimeDays', 'fatigueMinWindowImpressions'];
const INTEGER: (keyof RuleSet)[] = ['scaleConsecutiveDays', 'fatigueMinRuntimeDays', 'fatigueWindowDays', 'trackingGuardDays'];
const SHARE: (keyof RuleSet)[] = ['fatigueDropShare', 'newConceptShareMin', 'newConceptShareMax'];

/** Merges customer overrides into the start values and validates the result. */
export function resolveRules(overrides: Partial<RuleSet>): RuleResolution {
  const merged = { ...DEFAULT_RULES, ...overrides } as RuleSet;
  const errors: RuleError[] = [];
  const num = (field: keyof RuleSet) => merged[field] as unknown;

  if (num('targetCpa') === undefined || num('targetCpa') === null) errors.push({ field: 'targetCpa', code: 'required' });

  for (const field of [...POSITIVE, ...NON_NEGATIVE, ...SHARE]) {
    const value = num(field);
    if (value === undefined || value === null) {
      if (field !== 'targetCpa') errors.push({ field, code: 'required' });
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors.push({ field, code: 'invalid_value' });
    } else if (POSITIVE.includes(field) && value <= 0) {
      errors.push({ field, code: 'not_positive' });
    } else if (NON_NEGATIVE.includes(field) && value < 0) {
      errors.push({ field, code: 'not_positive' });
    } else if (SHARE.includes(field) && (value < 0 || value > 1 || (field === 'fatigueDropShare' && value === 0))) {
      errors.push({ field, code: 'out_of_range' });
    } else if (INTEGER.includes(field) && !Number.isInteger(value)) {
      errors.push({ field, code: 'not_integer' });
    }
  }
  if (merged.scaleMode !== 'aggregate' && merged.scaleMode !== 'daily') errors.push({ field: 'scaleMode', code: 'invalid_value' });
  if (typeof merged.trackingGuard !== 'boolean') errors.push({ field: 'trackingGuard', code: 'invalid_value' });
  if (
    typeof merged.newConceptShareMin === 'number' &&
    typeof merged.newConceptShareMax === 'number' &&
    merged.newConceptShareMin > merged.newConceptShareMax
  ) {
    errors.push({ field: 'newConceptShareMin', code: 'min_above_max' });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, rules: merged };
}

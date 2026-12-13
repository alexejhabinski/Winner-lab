import { describe, expect, it } from 'vitest';
import { checkKillDeterioration, checkKillNoResult, checkKillTooExpensive } from '../src/checks';
import { evaluateWeek } from '../src/evaluate';
import { ctx, daysEndingOn, input, repeat, rules, totals, AS_OF } from './helpers';

// Target CPA 40 EUR everywhere: test budget 120, no-result limit 120, expensive above CPA 80.

describe('Stoppen: kein Ergebnis (3x Ziel-CPA ohne Conversion)', () => {
  it('does not fire just below the limit', () => {
    expect(checkKillNoResult(totals({ spend: 119.99 }), ctx())).toBeNull();
  });

  it('fires exactly at 3x target CPA', () => {
    expect(checkKillNoResult(totals({ spend: 120 }), ctx())).toEqual({ spendCents: 12000, thresholdCents: 12000 });
  });

  it('does not fire with one conversion, however high the spend', () => {
    expect(checkKillNoResult(totals({ spend: 400, conversions: 1 }), ctx())).toBeNull();
  });

  it('respects a customer multiplier', () => {
    expect(checkKillNoResult(totals({ spend: 80 }), ctx({ killNoResultMultiplier: 2 }))).not.toBeNull();
    expect(checkKillNoResult(totals({ spend: 79.99 }), ctx({ killNoResultMultiplier: 2 }))).toBeNull();
  });

  it('is exact even when daily float spends add up to the limit', () => {
    // 0.1 + 0.2 style float noise must not push the total below 120.00
    const metrics = daysEndingOn('a', AS_OF, [...repeat(9, { spend: 13.33 }), { spend: 0.03 }]);
    const result = evaluateWeek(input(metrics, { rules: rules({ trackingGuard: false }) }));
    expect(result.decisions[0]).toMatchObject({ status: 'kill', ruleKey: 'kill_no_result' });
  });
});

describe('Stoppen: zu teuer (CPA über 2x Ziel-CPA nach vollem Testbudget)', () => {
  it('does not fire at exactly 2x target CPA', () => {
    expect(checkKillTooExpensive(totals({ spend: 160, conversions: 2 }), ctx())).toBeNull();
  });

  it('fires one cent above 2x target CPA', () => {
    expect(checkKillTooExpensive(totals({ spend: 160.02, conversions: 2 }), ctx())).toEqual({ cpaCents: 8001 });
  });

  it('does not fire before the full test budget is spent', () => {
    expect(checkKillTooExpensive(totals({ spend: 119.99, conversions: 1 }), ctx())).toBeNull();
  });

  it('fires at exactly the full test budget', () => {
    expect(checkKillTooExpensive(totals({ spend: 120, conversions: 1 }), ctx())).toEqual({ cpaCents: 12000 });
  });

  it('treats no conversion after the full budget as too expensive when the budget is below the no-result limit', () => {
    const c = ctx({ testBudgetMultiplier: 2 });
    expect(checkKillTooExpensive(totals({ spend: 80 }), c)).toEqual({ cpaCents: null });
  });
});

describe('Stoppen: Verschlechterung (Wochen-CPA über Ziel und schlechter als Vorwoche)', () => {
  const total = totals({ spend: 500, conversions: 10 });

  it('fires when the week is above target and worse than last week', () => {
    const week = totals({ spend: 100, conversions: 2 }); // 50
    const prev = totals({ spend: 90, conversions: 2 }); // 45
    expect(checkKillDeterioration(total, week, prev, ctx())).toEqual({ weekCpaCents: 5000, prevCpaCents: 4500 });
  });

  it('does not fire when the week is above target but better than last week', () => {
    const week = totals({ spend: 100, conversions: 2 }); // 50
    const prev = totals({ spend: 110, conversions: 2 }); // 55
    expect(checkKillDeterioration(total, week, prev, ctx())).toBeNull();
  });

  it('does not fire when the week CPA is exactly the target, even if worse than last week', () => {
    const week = totals({ spend: 80, conversions: 2 }); // 40
    const prev = totals({ spend: 60, conversions: 2 }); // 30
    expect(checkKillDeterioration(total, week, prev, ctx())).toBeNull();
  });

  it('does not fire on an equal week CPA', () => {
    const week = totals({ spend: 100, conversions: 2 });
    expect(checkKillDeterioration(total, week, week, ctx())).toBeNull();
  });

  it('fires when the week has no conversion and last week had some', () => {
    const week = totals({ spend: 60 });
    const prev = totals({ spend: 90, conversions: 2 });
    expect(checkKillDeterioration(total, week, prev, ctx())).toEqual({ weekCpaCents: null, prevCpaCents: 4500 });
  });

  it('does not fire below the minimum week spend (1x target CPA)', () => {
    const prev = totals({ spend: 30, conversions: 1 });
    expect(checkKillDeterioration(total, totals({ spend: 39.99 }), prev, ctx())).toBeNull();
    expect(checkKillDeterioration(total, totals({ spend: 40 }), prev, ctx())).not.toBeNull();
  });

  it('does not fire while the ad is still within its test budget', () => {
    const week = totals({ spend: 100, conversions: 1 });
    const prev = totals({ spend: 19, conversions: 1 });
    expect(checkKillDeterioration(totals({ spend: 119, conversions: 2 }), week, prev, ctx())).toBeNull();
  });

  it('does not fire without spend in the previous week', () => {
    const week = totals({ spend: 100, conversions: 1 });
    expect(checkKillDeterioration(total, week, totals({}), ctx())).toBeNull();
  });

  it('marks a former winner in the decision', () => {
    // Winner overall (10 conv at 30), but week 50 is bad: 2 conv at 60 after 2 conv at 45.
    const metrics = [
      ...daysEndingOn('w', '2026-11-29', repeat(14, { spend: 15, conv: 0.5 })), // 210 / 7 conv
      ...daysEndingOn('w', '2026-12-06', [...repeat(6, { spend: 15 }), { spend: 0, conv: 2 }]), // prev week 90 / 2
      ...daysEndingOn('w', AS_OF, [...repeat(6, { spend: 20 }), { spend: 0, conv: 2 }]), // week 120 / 2 = 60
    ];
    const result = evaluateWeek(input(metrics, { rules: rules() }));
    expect(result.decisions[0]).toMatchObject({
      status: 'kill',
      ruleKey: 'kill_deterioration',
      isWinner: true,
      reason: { key: 'kill_deterioration', weekCpa: 60, prevCpa: 45, wasWinner: true },
    });
  });
});

import { describe, expect, it } from 'vitest';
import { checkScale, checkWinner } from '../src/checks';
import { evaluateWeek } from '../src/evaluate';
import { ctx, daysEndingOn, input, repeat, series, totals, AS_OF } from './helpers';

describe('Gewinner (mindestens 3 Conversions bei CPA höchstens Ziel-CPA)', () => {
  it('fires with 3 conversions at exactly the target CPA', () => {
    expect(checkWinner(totals({ spend: 120, conversions: 3 }), ctx())).toEqual({ conversions: 3, cpaCents: 4000 });
  });

  it('does not fire with only 2 conversions, even at a great CPA', () => {
    expect(checkWinner(totals({ spend: 20, conversions: 2 }), ctx())).toBeNull();
  });

  it('does not fire one cent above the target CPA', () => {
    expect(checkWinner(totals({ spend: 120.03, conversions: 3 }), ctx())).toBeNull();
  });

  it('respects a customer minimum', () => {
    expect(checkWinner(totals({ spend: 100, conversions: 4 }), ctx({ winnerMinConversions: 5 }))).toBeNull();
    expect(checkWinner(totals({ spend: 100, conversions: 5 }), ctx({ winnerMinConversions: 5 }))).not.toBeNull();
  });

  it('shows a fresh winner in "Weiter testen" with a hint to scale later', () => {
    const metrics = daysEndingOn('a', AS_OF, repeat(4, { spend: 25, conv: 1 }));
    const [decision] = evaluateWeek(input(metrics)).decisions;
    expect(decision).toMatchObject({
      status: 'winner',
      column: 'test',
      ruleKey: 'winner',
      isWinner: true,
      reason: { key: 'winner', conversions: 4, cpa: 25, targetCpa: 40, scaleDays: 7 },
    });
  });
});

describe('Skalieren (7 Tage in Folge im Ziel)', () => {
  it('fires when the ad ran all 7 days and the 7-day CPA is in target', () => {
    const s = series('a', daysEndingOn('a', AS_OF, repeat(7, { spend: 30, conv: 1 })));
    expect(checkScale(s, ctx())).toEqual({ days: 7, cpaCents: 3000 });
  });

  it('fires at exactly the target CPA over 7 days', () => {
    const s = series('a', daysEndingOn('a', AS_OF, repeat(7, { spend: 40, conv: 1 })));
    expect(checkScale(s, ctx())).toEqual({ days: 7, cpaCents: 4000 });
  });

  it('does not fire one cent above the target CPA', () => {
    const s = series('a', daysEndingOn('a', AS_OF, [...repeat(6, { spend: 40, conv: 1 }), { spend: 40.07, conv: 1 }]));
    expect(checkScale(s, ctx())).toBeNull();
  });

  it('does not fire if the ad had a day without delivery', () => {
    const s = series('a', daysEndingOn('a', AS_OF, [...repeat(3, { spend: 30, conv: 1 }), { spend: 0 }, ...repeat(3, { spend: 30, conv: 2 })]));
    expect(checkScale(s, ctx())).toBeNull();
  });

  it('does not fire after only 6 days', () => {
    const s = series('a', daysEndingOn('a', AS_OF, repeat(6, { spend: 30, conv: 1 })));
    expect(checkScale(s, ctx())).toBeNull();
  });

  it('daily mode needs every single day in target, aggregate mode does not', () => {
    const metrics = daysEndingOn('a', AS_OF, [{ spend: 30, conv: 0 }, ...repeat(6, { spend: 30, conv: 2 })]);
    expect(checkScale(series('a', metrics), ctx({ scaleMode: 'aggregate' }))).not.toBeNull();
    expect(checkScale(series('a', metrics), ctx({ scaleMode: 'daily' }))).toBeNull();
  });

  it('only scales winners', () => {
    // 7 days in target but only 2 conversions in total: not a winner, so no scale.
    const metrics = daysEndingOn('a', AS_OF, [...repeat(5, { spend: 5 }), { spend: 5, conv: 1 }, { spend: 5, conv: 1 }]);
    const [decision] = evaluateWeek(input(metrics)).decisions;
    expect(decision?.status).toBe('testing');
  });

  it('puts a stable winner into "Skalieren"', () => {
    const metrics = daysEndingOn('a', AS_OF, repeat(10, { spend: 30, conv: 1 }));
    const [decision] = evaluateWeek(input(metrics)).decisions;
    expect(decision).toMatchObject({ status: 'scale', column: 'scale', ruleKey: 'scale', reason: { key: 'scale', days: 7, cpa: 30 } });
  });
});

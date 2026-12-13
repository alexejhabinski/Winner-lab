import { describe, expect, it } from 'vitest';
import { evaluateWeek } from '../src/evaluate';
import { daysEndingOn, input, repeat, rules, AS_OF } from './helpers';

/** A second ad with conversions keeps the tracking guard quiet. */
const healthyNeighbour = () => daysEndingOn('n', AS_OF, repeat(7, { spend: 10, conv: 1 }));

describe('Testbudget (bis 3x Ziel-CPA)', () => {
  const decisionFor = (spend: number, conv: number, overrides = {}) => {
    const metrics = [...daysEndingOn('a', AS_OF, [{ spend, conv }]), ...healthyNeighbour()];
    return evaluateWeek(input(metrics, { rules: rules(overrides) })).decisions.find((d) => d.adId === 'a');
  };

  it('keeps an ad in test while spend is below the test budget', () => {
    expect(decisionFor(60, 0)).toMatchObject({
      status: 'testing',
      column: 'test',
      ruleKey: 'test_budget',
      reason: { key: 'testing_in_budget', spend: 60, budget: 120, share: 0.5, conversions: 0 },
    });
  });

  it('keeps an ad in test one cent below the budget without conversion', () => {
    expect(decisionFor(119.99, 0)?.status).toBe('testing');
  });

  it('stops testing at exactly the budget without conversion', () => {
    expect(decisionFor(120, 0)?.status).toBe('kill');
  });

  it('keeps watching after the budget when CPA is between target and 2x target', () => {
    expect(decisionFor(130, 2)).toMatchObject({ status: 'testing', reason: { key: 'testing_budget_used', cpa: 65 } });
  });

  it('keeps an ad running after the budget when CPA is in target but conversions are below the winner minimum', () => {
    expect(decisionFor(130, 4, { winnerMinConversions: 5 })).toMatchObject({
      status: 'testing',
      reason: { key: 'testing_budget_used', cpa: 32.5, winnerMinConversions: 5 },
    });
  });
});

describe('Tracking-Schutz (keine Conversion im ganzen Account)', () => {
  const failing = () => daysEndingOn('a', AS_OF, repeat(10, { spend: 20 }));

  it('rates nothing and warns when the whole account had no conversion in 14 days', () => {
    const result = evaluateWeek(input(failing()));
    expect(result.decisions[0]).toMatchObject({ status: 'insufficient_data', column: 'unrated', ruleKey: 'tracking_guard' });
    expect(result.warnings).toContainEqual({ code: 'tracking_suspect', days: 14 });
  });

  it('rates normally as soon as the account has one conversion', () => {
    const result = evaluateWeek(input([...failing(), ...daysEndingOn('n', AS_OF, [{ spend: 5, conv: 1 }])]));
    expect(result.decisions.find((d) => d.adId === 'a')?.status).toBe('kill');
  });

  it('counts only the last 14 days: a conversion 15 days ago does not help', () => {
    const old = daysEndingOn('n', '2026-11-29', [{ spend: 5, conv: 1 }]); // 15 days before AS_OF
    const result = evaluateWeek(input([...failing(), ...old]));
    expect(result.decisions.find((d) => d.adId === 'a')?.status).toBe('insufficient_data');
  });

  it('a conversion exactly 14 days back (inclusive) keeps the guard quiet', () => {
    const edge = daysEndingOn('n', '2026-11-30', [{ spend: 5, conv: 1 }]);
    const result = evaluateWeek(input([...failing(), ...edge]));
    expect(result.decisions.find((d) => d.adId === 'a')?.status).toBe('kill');
  });

  it('can be switched off per customer', () => {
    const result = evaluateWeek(input(failing(), { rules: rules({ trackingGuard: false }) }));
    expect(result.decisions[0]?.status).toBe('kill');
    expect(result.warnings.map((w) => w.code)).not.toContain('tracking_suspect');
  });
});

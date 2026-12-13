import { describe, expect, it } from 'vitest';
import { addDays, diffDays, isoWeekOf, parseIsoWeek } from '../src/dates';
import { evaluateWeek, mixStatus } from '../src/evaluate';
import { de } from '../src/index';
import { resolveRules } from '../src/rules';
import { days, daysEndingOn, input, repeat, AS_OF, WEEK_START } from './helpers';

describe('ISO weeks', () => {
  it('parses week 50 of 2026 in all accepted spellings', () => {
    for (const s of ['2026-W50', '2026-50', '2026W50', ' 2026-w50 ']) {
      expect(parseIsoWeek(s)).toMatchObject({ label: '2026-W50', start: '2026-12-07', end: '2026-12-13' });
    }
  });

  it('handles the 53-week year 2026 and the turn of the year', () => {
    expect(parseIsoWeek('2026-53')).toMatchObject({ start: '2026-12-28', end: '2027-01-03' });
    expect(parseIsoWeek('2027-01')).toMatchObject({ start: '2027-01-04', end: '2027-01-10' });
    expect(isoWeekOf('2027-01-01').label).toBe('2026-W53');
    expect(isoWeekOf('2026-01-01').label).toBe('2026-W01');
  });

  it('rejects weeks that do not exist and bad input', () => {
    expect(() => parseIsoWeek('2027-53')).toThrow(/1 bis 52/);
    expect(() => parseIsoWeek('2026-00')).toThrow();
    expect(() => parseIsoWeek('KW50')).toThrow(/Ungültige Kalenderwoche/);
  });

  it('adds and diffs days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-12-07', '2026-12-13')).toBe(6);
  });
});

describe('Kreativmix (Ziel 40 bis 50 % neue Konzepte)', () => {
  it('treats 40 % and 50 % as within the target band', () => {
    expect(mixStatus(0.4, 0.4, 0.5, true, 5)).toBe('within');
    expect(mixStatus(0.5, 0.4, 0.5, true, 2)).toBe('within');
  });

  it('flags shares below and above the band', () => {
    expect(mixStatus(0.39, 0.4, 0.5, true, 10)).toBe('below');
    expect(mixStatus(0.51, 0.4, 0.5, true, 10)).toBe('above');
  });

  it('is unknown without Parent-Ad data and empty without new ads', () => {
    expect(mixStatus(null, 0.4, 0.5, false, 3)).toBe('unknown');
    expect(mixStatus(null, 0.4, 0.5, true, 0)).toBe('no_new_ads');
  });

  it('counts ads with their first spend in the week as new, parents as iterations', () => {
    const metrics = [
      ...daysEndingOn('old', AS_OF, repeat(20, { spend: 10, conv: 1 })),
      ...days('n1', WEEK_START, repeat(3, { spend: 10 })),
      ...days('n2', WEEK_START, repeat(3, { spend: 10 })),
      ...days('i1', WEEK_START, repeat(3, { spend: 10 })),
      ...days('i2', WEEK_START, repeat(3, { spend: 10 })),
      ...days('i3', WEEK_START, repeat(3, { spend: 10 })),
    ];
    const ads = ['old', 'n1', 'n2', 'i1', 'i2', 'i3'].map((id) => ({ adId: id, name: id, parentAdId: id.startsWith('i') ? 'old' : null }));
    const { summary } = evaluateWeek(input(metrics, { ads }));
    expect(summary).toMatchObject({ newAds: 5, newConcepts: 2, iterations: 3, newConceptShare: 0.4, mixStatus: 'within' });
  });
});

describe('Wochenzusammenfassung', () => {
  it('sums spend and conversions of the week only and compares CPA with the target', () => {
    const metrics = [
      ...daysEndingOn('a', '2026-12-06', repeat(7, { spend: 100, conv: 1 })), // previous week
      ...daysEndingOn('a', AS_OF, repeat(7, { spend: 20, conv: 1 })),
      ...daysEndingOn('b', AS_OF, repeat(7, { spend: 10 })),
    ];
    const { summary } = evaluateWeek(input(metrics));
    expect(summary).toMatchObject({ spend: 210, conversions: 7, cpa: 30, targetCpa: 40, cpaOnTarget: true, activeAds: 2 });
  });

  it('ignores data after the week and counts ads without spend in the week as inactive', () => {
    const metrics = [
      ...daysEndingOn('a', AS_OF, repeat(7, { spend: 10, conv: 1 })),
      ...days('future', '2026-12-14', repeat(3, { spend: 500 })),
      ...daysEndingOn('paused', '2026-12-01', repeat(5, { spend: 10 })),
    ];
    const result = evaluateWeek(input(metrics));
    expect(result.decisions.map((d) => d.adId)).toEqual(['a']);
    expect(result.summary.inactiveAds).toBe(1);
    expect(result.dataRange).toEqual({ from: '2026-11-27', to: AS_OF });
  });

  it('warns when the data ends before the week does', () => {
    const metrics = daysEndingOn('a', '2026-12-11', repeat(7, { spend: 10, conv: 1 }));
    expect(evaluateWeek(input(metrics)).warnings).toContainEqual({ code: 'data_incomplete', lastDate: '2026-12-11', weekEnd: AS_OF });
  });

  it('sorts columns in board order: stop, scale, iterate, test', () => {
    const metrics = [
      ...daysEndingOn('test', AS_OF, [{ spend: 10, conv: 0 }]),
      ...daysEndingOn('scale', AS_OF, repeat(8, { spend: 30, conv: 1 })),
      ...daysEndingOn('stop', AS_OF, repeat(8, { spend: 20 })),
    ];
    expect(evaluateWeek(input(metrics)).decisions.map((d) => d.column)).toEqual(['stop', 'scale', 'test']);
  });
});

describe('Regelset', () => {
  it('accepts the start values with a target CPA', () => {
    expect(resolveRules({ targetCpa: 40 })).toMatchObject({ ok: true, rules: { testBudgetMultiplier: 3, fatigueDropShare: 0.3 } });
  });

  it('requires a target CPA and positive numbers', () => {
    const result = resolveRules({ testBudgetMultiplier: 0 } as never);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContainEqual({ field: 'targetCpa', code: 'required' });
      expect(result.errors).toContainEqual({ field: 'testBudgetMultiplier', code: 'not_positive' });
      expect(de.formatRuleError(result.errors[0]!)).toBe('Ziel-CPA fehlt.');
    }
  });

  it('rejects inconsistent shares, whole-day fields and modes', () => {
    const result = resolveRules({ targetCpa: 40, newConceptShareMin: 0.6, scaleConsecutiveDays: 6.5, scaleMode: 'weekly' as never, fatigueDropShare: 1.2 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((e) => `${e.field}:${e.code}`)).toEqual(
        expect.arrayContaining(['newConceptShareMin:min_above_max', 'scaleConsecutiveDays:not_integer', 'scaleMode:invalid_value', 'fatigueDropShare:out_of_range']),
      );
    }
  });
});

describe('Begründungstexte', () => {
  it('formats reasons as one German sentence with euro amounts', () => {
    expect(de.formatReason({ key: 'kill_no_result', spend: 125.5, threshold: 120, multiplier: 3 })).toBe(
      '125,50 € ausgegeben ohne eine Conversion, die Grenze liegt bei 120,00 € (3x Ziel-CPA).',
    );
    expect(de.formatReason({ key: 'scale', days: 7, cpa: 32.5, targetCpa: 40 })).toBe(
      '7 Tage am Stück im Ziel mit 32,50 € CPA (Ziel 40,00 €): Budget schrittweise erhöhen.',
    );
    expect(
      de.formatReason({ key: 'iterate', fatigue: { metric: 'hook_rate', best: 0.28, last: 0.09, drop: 0.678, runtimeDays: 21 } }),
    ).toBe('Gewinner mit Ermüdung: Hook Rate fiel nach 21 Tagen von 28,0 % auf 9,0 % (minus 68 %), jetzt neue Hooks, Formate oder Creator davon testen.');
  });

  it('never contains an em dash', () => {
    const all = [
      de.formatReason({ key: 'kill_deterioration', weekCpa: null, prevCpa: 45, targetCpa: 40, wasWinner: true }),
      de.formatReason({ key: 'testing_budget_used', spend: 130, conversions: 2, cpa: 65, targetCpa: 40, winnerMinConversions: 3 }),
      de.formatReason({ key: 'tracking_guard', days: 14 }),
      de.formatWarning({ code: 'data_incomplete', lastDate: '2026-12-11', weekEnd: '2026-12-13' }),
    ].join(' ');
    expect(all).not.toContain(String.fromCharCode(0x2014));
    expect(all).toContain('Diese Woche keine Conversion, über dem Ziel von 40,00 € und schlechter als letzte Woche (45,00 €); die Ad war ein Gewinner');
  });
});

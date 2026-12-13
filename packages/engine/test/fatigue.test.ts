import { describe, expect, it } from 'vitest';
import { detectFatigue } from '../src/checks';
import { evaluateWeek } from '../src/evaluate';
import { ctx, days, daysEndingOn, input, repeat, series, AS_OF, type DaySpec } from './helpers';

const strongVideo: DaySpec = { spend: 10, impressions: 1000, views3s: 300, clicks: 10 }; // hook rate 30 %
const video = (views3s: number): DaySpec => ({ spend: 10, impressions: 1000, views3s, clicks: 10 });

/** n strong days followed by weak days, ending on AS_OF. */
function videoAd(strongDays: number, weakDays: number, weakViews: number) {
  return series('v', daysEndingOn('v', AS_OF, [...repeat(strongDays, strongVideo), ...repeat(weakDays, video(weakViews))]));
}

describe('Ermüdung (Laufzeit über 14 Tage, Hook Rate oder CTR mindestens 30 % unter Bestwert)', () => {
  it('fires on day 15 with a hook rate drop of exactly 30 %', () => {
    const signal = detectFatigue(videoAd(8, 7, 210), ctx(), true);
    expect(signal).toMatchObject({ metric: 'hook_rate', runtimeDays: 15 });
    expect(signal!.best).toBeCloseTo(0.3);
    expect(signal!.last).toBeCloseTo(0.21);
    expect(signal!.drop).toBeCloseTo(0.3);
  });

  it('does not fire on day 14, however big the drop', () => {
    expect(detectFatigue(videoAd(7, 7, 50), ctx(), true)).toBeNull();
  });

  it('does not fire with a drop of 29 %', () => {
    expect(detectFatigue(videoAd(8, 7, 213), ctx(), true)).toBeNull();
  });

  it('judges statics on CTR alone', () => {
    const s = series('s', daysEndingOn('s', AS_OF, [...repeat(8, { spend: 10, clicks: 20 }), ...repeat(7, { spend: 10, clicks: 12 })]));
    const signal = detectFatigue(s, ctx(), false);
    expect(signal).toMatchObject({ metric: 'ctr' });
    expect(signal!.drop).toBeCloseTo(0.4);
  });

  it('ignores the hook rate for statics even if views are passed as zero', () => {
    const s = series('s', daysEndingOn('s', AS_OF, repeat(20, { spend: 10, clicks: 10 })));
    expect(detectFatigue(s, ctx(), false)).toBeNull();
  });

  it('does not fire when the last window has too few impressions', () => {
    const s = series('v', daysEndingOn('v', AS_OF, [...repeat(8, strongVideo), ...repeat(7, { spend: 1, impressions: 100, views3s: 5 })]));
    expect(detectFatigue(s, ctx(), true)).toBeNull();
  });

  it('ignores windows below the impression minimum when finding the best value', () => {
    // A tiny first week with an extreme hook rate, a pause, then normal delivery at 25 %.
    const metrics = [
      ...days('v', '2026-11-11', repeat(7, { spend: 1, impressions: 100, views3s: 90, clicks: 1 })),
      ...days('v', '2026-11-25', repeat(19, video(250))),
    ];
    expect(detectFatigue(series('v', metrics), ctx(), true)).toBeNull();
    // Control: with a lower minimum the tiny week counts and becomes the best value.
    expect(detectFatigue(series('v', metrics), ctx({ fatigueMinWindowImpressions: 500 }), true)?.metric).toBe('hook_rate');
  });

  it('reports the metric with the larger drop', () => {
    const s = series(
      'v',
      daysEndingOn('v', AS_OF, [...repeat(8, { ...strongVideo, clicks: 20 }), ...repeat(7, { spend: 10, views3s: 200, clicks: 8 })]),
    );
    expect(detectFatigue(s, ctx(), true)?.metric).toBe('ctr');
  });

  it('marks a non-winner with fatigue as "Stoppen"', () => {
    // Low spend keeps the ad inside its test budget, so no kill rule fires first.
    const metrics = daysEndingOn('v', AS_OF, [...repeat(8, { ...strongVideo, spend: 5 }), ...repeat(8, { ...video(150), spend: 5 })]);
    // One recent conversion keeps the tracking guard quiet; the ad is no winner.
    metrics.at(-1)!.conversions = 1;
    const [decision] = evaluateWeek(input(metrics)).decisions;
    expect(decision).toMatchObject({ status: 'fatigue', column: 'stop', ruleKey: 'fatigue' });
  });
});

describe('Iterieren (Gewinner mit Ermüdungssignal)', () => {
  const winnerWithFatigue = () => {
    const metrics = daysEndingOn('v', AS_OF, [...repeat(8, { ...strongVideo, conv: 1 }), ...repeat(8, { ...video(150), conv: 1 })]);
    return evaluateWeek(input(metrics)).decisions[0];
  };

  it('puts a winner with fatigue into "Iterieren"', () => {
    expect(winnerWithFatigue()).toMatchObject({ status: 'iterate', column: 'iterate', ruleKey: 'fatigue', isWinner: true });
  });

  it('prefers "Iterieren" over "Skalieren" when both apply', () => {
    // CPA 10 every day (in target for 7+ days) but the hook rate halved.
    expect(winnerWithFatigue()?.status).toBe('iterate');
  });

  it('keeps a winner without fatigue out of "Iterieren"', () => {
    const metrics = daysEndingOn('v', AS_OF, repeat(16, { ...strongVideo, conv: 1 }));
    expect(evaluateWeek(input(metrics)).decisions[0]?.status).toBe('scale');
  });
});

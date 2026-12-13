/**
 * Per-ad daily series with money in integer cents, so threshold checks at
 * the boundaries (e.g. exactly 3x target CPA) are exact.
 */
import { addDays } from './dates';
import type { DailyMetric } from './types';

export const toCents = (amount: number): number => Math.round(amount * 100);
export const fromCents = (cents: number): number => cents / 100;

export interface Totals {
  spendCents: number;
  impressions: number;
  views3s: number;
  thruplays: number;
  outboundClicks: number;
  conversions: number;
  /** Days with spend > 0. */
  activeDays: number;
}

const EMPTY: Totals = { spendCents: 0, impressions: 0, views3s: 0, thruplays: 0, outboundClicks: 0, conversions: 0, activeDays: 0 };

export class AdSeries {
  private readonly days = new Map<string, Totals>();
  readonly firstSpendDate: string | null;

  constructor(
    readonly adId: string,
    metrics: DailyMetric[],
  ) {
    for (const m of metrics) {
      if (this.days.has(m.date)) throw new Error(`Doppelte Tageszeile für Ad ${adId} am ${m.date}.`);
      const spendCents = toCents(m.spend);
      this.days.set(m.date, {
        spendCents,
        impressions: m.impressions,
        views3s: m.views3s,
        thruplays: m.thruplays,
        outboundClicks: m.outboundClicks,
        conversions: m.conversions,
        activeDays: spendCents > 0 ? 1 : 0,
      });
    }
    const spendDates = [...this.days.entries()].filter(([, d]) => d.spendCents > 0).map(([date]) => date).sort();
    this.firstSpendDate = spendDates[0] ?? null;
  }

  day(date: string): Totals {
    return this.days.get(date) ?? EMPTY;
  }

  /** Sum over from..to inclusive. Missing days count as zero. */
  totals(from: string | null, to: string): Totals {
    const t = { ...EMPTY };
    for (const [date, d] of this.days) {
      if ((from !== null && date < from) || date > to) continue;
      t.spendCents += d.spendCents;
      t.impressions += d.impressions;
      t.views3s += d.views3s;
      t.thruplays += d.thruplays;
      t.outboundClicks += d.outboundClicks;
      t.conversions += d.conversions;
      t.activeDays += d.activeDays;
    }
    return t;
  }

  /** Totals of the window of `length` days ending on `end`. */
  window(end: string, length: number): Totals {
    return this.totals(addDays(end, -(length - 1)), end);
  }
}

export function cpaCents(t: Totals): number | null {
  return t.conversions > 0 ? t.spendCents / t.conversions : null;
}

export function hookRate(t: Totals): number | null {
  return t.impressions > 0 ? t.views3s / t.impressions : null;
}

export function ctr(t: Totals): number | null {
  return t.impressions > 0 ? t.outboundClicks / t.impressions : null;
}

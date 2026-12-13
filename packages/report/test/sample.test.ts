import { describe, expect, it } from 'vitest';
import type { BoardColumn, Decision } from '@winner-lab/engine';
import { pickSample } from '../src/sample';

function decision(adId: string, column: BoardColumn): Decision {
  return { adId, adName: adId, column } as Decision;
}

const decisions: Decision[] = [
  ...['s1', 's2', 's3', 's4'].map((id) => decision(id, 'stop')),
  decision('k1', 'scale'),
  decision('i1', 'iterate'),
  ...['t1', 't2', 't3', 't4', 't5', 't6'].map((id) => decision(id, 'test')),
];

describe('pickSample', () => {
  it('returns at most the requested size', () => {
    expect(pickSample(decisions, 10, '2026-W50')).toHaveLength(10);
  });

  it('covers every board column before taking a second ad of one column', () => {
    const picked = pickSample(decisions, 4, '2026-W50');
    expect(picked.map((d) => d.column).sort()).toEqual(['iterate', 'scale', 'stop', 'test']);
  });

  it('is deterministic for the same seed', () => {
    const a = pickSample(decisions, 6, '2026-W50').map((d) => d.adId);
    const b = pickSample([...decisions].reverse(), 6, '2026-W50').map((d) => d.adId);
    expect(a).toEqual(b);
  });

  it('can pick different ads for another week', () => {
    const weeks = ['2026-W48', '2026-W49', '2026-W50', '2026-W51', '2026-W52'];
    const firstStops = new Set(weeks.map((w) => pickSample(decisions, 1, w)[0]!.adId));
    expect(firstStops.size).toBeGreaterThan(1);
  });

  it('returns all decisions when there are fewer than requested', () => {
    expect(pickSample(decisions.slice(0, 3), 10, 'x')).toHaveLength(3);
    expect(pickSample([], 10, 'x')).toEqual([]);
  });
});

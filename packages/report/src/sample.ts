/**
 * Picks the decisions for the coach comparison (Phase 1 acceptance: at least
 * 8 of 10 sample decisions match the coach). Deterministic per week, and
 * spread across the board columns so every kind of decision gets checked.
 */
import type { BoardColumn, Decision } from '@winner-lab/engine';

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

const ORDER: BoardColumn[] = ['stop', 'scale', 'iterate', 'test', 'unrated'];

export function pickSample(decisions: Decision[], size: number, seed: string): Decision[] {
  const queues = ORDER.map((column) =>
    decisions
      .filter((d) => d.column === column)
      .sort((a, b) => fnv1a(`${seed}:${a.adId}`) - fnv1a(`${seed}:${b.adId}`)),
  );
  const picked: Decision[] = [];
  while (picked.length < size && queues.some((q) => q.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next && picked.length < size) picked.push(next);
    }
  }
  return picked;
}

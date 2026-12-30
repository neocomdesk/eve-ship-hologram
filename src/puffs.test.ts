import { describe, expect, it } from 'vitest';
import { createPuffRing } from './puffs.ts';

describe('createPuffRing', () => {
  it('draws what is still alive, and nothing after', () => {
    const ring = createPuffRing(10, 2);
    expect(ring.add(4, 0)).toEqual([{ first: 0, count: 4 }]);
    expect(ring.add(3, 1)).toEqual([{ first: 4, count: 3 }]);
    expect(ring.live(1)).toEqual([{ first: 0, count: 7 }]);
    expect(ring.live(2.5)).toEqual([{ first: 4, count: 3 }]);
    expect(ring.live(4)).toEqual([]);
  });

  it('wraps round, over the oldest', () => {
    const ring = createPuffRing(10, 9);
    ring.add(8, 0);
    expect(ring.add(5, 1)).toEqual([
      { first: 8, count: 2 },
      { first: 0, count: 3 },
    ]);
    expect(ring.live(1).reduce((sum, { count }) => sum + count, 0)).toBe(10);
    expect(ring.add(0, 2)).toEqual([]);
  });

  it('can be emptied', () => {
    const ring = createPuffRing(10, 9);
    ring.add(8, 0);
    ring.clear();
    expect(ring.live(0)).toEqual([]);
  });
});

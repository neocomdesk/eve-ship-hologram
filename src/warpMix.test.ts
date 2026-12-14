import { describe, expect, it } from 'vitest';
import { warpMix } from './warpMix.ts';

describe('warpMix', () => {
  it('fades the rest set out in warp when the hull has no warp set', () => {
    expect(warpMix(0, false)).toEqual({ rest: 1, inWarp: 0 });
    expect(warpMix(0.25, false)).toEqual({ rest: 0.75, inWarp: 0 });
    expect(warpMix(1, false)).toEqual({ rest: 0, inWarp: 0 });
  });

  it('crossfades to the warp set when the hull has one', () => {
    expect(warpMix(0.25, true)).toEqual({ rest: 0.75, inWarp: 0.25 });
  });
});

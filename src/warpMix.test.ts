import { describe, expect, it } from 'vitest';
import { WARP_RAMP_SECONDS, warpMix, warpRampLength } from './warpMix.ts';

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

describe('warpRampLength', () => {
  it('uses the clip length when the hull has one', () => {
    expect(warpRampLength(true, 1.2)).toBe(1.2);
  });

  it('gives a hull without a warp clip a timed ramp', () => {
    expect(warpRampLength(true, undefined)).toBe(WARP_RAMP_SECONDS);
    expect(warpRampLength(true, 0)).toBe(WARP_RAMP_SECONDS);
  });

  it('is instant when not animated', () => {
    expect(warpRampLength(false, undefined)).toBe(0);
    expect(warpRampLength(false, 1.2)).toBe(0);
  });
});

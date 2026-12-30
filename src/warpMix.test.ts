import { describe, expect, it } from 'vitest';
import { glowShaders, lightShaders, skinShaders } from './shaders.ts';
import {
  WARP_ENGINE_SECONDS,
  WARP_LIGHT,
  WARP_RAMP_SECONDS,
  warpLightGlsl,
  warpMix,
  warpRampLength,
  warpSequence,
} from './warpMix.ts';

describe('warpMix', () => {
  it('fades the rest set out in warp when the hull has no warp set', () => {
    expect(warpMix(0, false)).toEqual({ rest: 1, inWarp: 0, inSiege: 0 });
    expect(warpMix(0.25, false)).toEqual({ rest: 0.75, inWarp: 0, inSiege: 0 });
    expect(warpMix(1, false)).toEqual({ rest: 0, inWarp: 0, inSiege: 0 });
  });

  it('crossfades to the warp set when the hull has one', () => {
    expect(warpMix(0.25, true)).toEqual({ rest: 0.75, inWarp: 0.25, inSiege: 0 });
  });

  it('crossfades to the siege set only where the hull has one', () => {
    expect(warpMix(0, false, 0.25, true)).toEqual({ rest: 0.75, inWarp: 0, inSiege: 0.25 });
    expect(warpMix(0, false, 0.25, false)).toEqual({ rest: 1, inWarp: 0, inSiege: 0 });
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

describe('warpSequence', () => {
  it('changes the engines first, then the hull, both into and out of warp', () => {
    const warp = warpSequence();
    warp.set(true, true, 6, 10);
    expect(warp.engines(10 + WARP_ENGINE_SECONDS / 2)).toBeCloseTo(0.5);
    expect(warp.body(10 + WARP_ENGINE_SECONDS)).toBe(0);
    expect(warp.engines(10 + WARP_ENGINE_SECONDS)).toBe(1);
    expect(warp.body(10 + WARP_ENGINE_SECONDS + 3)).toBeCloseTo(0.5);
    warp.set(false, true, 6, 30);
    expect(warp.engines(30 + WARP_ENGINE_SECONDS)).toBe(0);
    expect(warp.body(30 + WARP_ENGINE_SECONDS)).toBe(1);
    expect(warp.body(30 + WARP_ENGINE_SECONDS + 6)).toBe(0);
  });

  it('keeps moving until the hull has finished', () => {
    const warp = warpSequence();
    warp.set(true, true, 6, 10);
    expect(warp.moving(10 + WARP_ENGINE_SECONDS + 5)).toBe(true);
    expect(warp.moving(10 + WARP_ENGINE_SECONDS + 6)).toBe(false);
  });

  it('switches at once when not animated', () => {
    const warp = warpSequence();
    expect(warp.set(true, false, 6, 10)).toBe(10);
    expect([warp.engines(10), warp.body(10), warp.moving(10)]).toEqual([1, 1, false]);
  });

  it('says when the hull starts to move', () => {
    expect(warpSequence().set(true, true, 6, 10)).toBe(10 + WARP_ENGINE_SECONDS);
  });
});

describe('warp light colour', () => {
  it('is the engine default PrimaryWarpFx orange-red', () => {
    expect(WARP_LIGHT).toEqual([1, 99 / 255, 51 / 255]);
    expect(warpLightGlsl).toBe('vec3(1.0000, 0.3882, 0.2000)');
  });

  it('is blended in by the light and glow decal shaders', () => {
    expect(lightShaders[0]).toContain(`mix(tint.rgb, ${warpLightGlsl} * lit, warp)`);
    expect(glowShaders[1]).toContain(warpLightGlsl);
    expect(glowShaders[1]).toContain('uniform float warp;');
    expect(skinShaders[1]).toContain(`mix(glowColor, ${warpLightGlsl} *`);
  });
});

describe('warp colour', () => {
  const tuned = () => {
    const warp = warpSequence();
    warp.tune({ step: 1, into: [0, 0, 0.5, 1], outOf: [1, 1, 0] });
    return warp;
  };

  it('follows the curve from the moment warp starts, and back after it ends', () => {
    const warp = tuned();
    warp.set(true, true, 1, 10);
    expect([10, 11.5, 12, 12.5, 20].map(warp.colour)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    warp.set(false, true, 1, 20);
    expect([20, 21, 21.5, 30].map(warp.colour)).toEqual([1, 1, 0.5, 0]);
  });

  it('keeps moving until the curve has run', () => {
    const warp = tuned();
    warp.set(true, true, 1, 10);
    expect(warp.moving(12.9)).toBe(true);
    expect(warp.moving(13)).toBe(false);
  });

  it('is instant when not animated', () => {
    const warp = tuned();
    warp.set(true, false, 1, 10);
    expect(warp.colour(10)).toBe(1);
  });
});

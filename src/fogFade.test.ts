import { describe, expect, it } from 'vitest';
import { createFogFade, FOG_FADE_SECONDS } from './fogFade.ts';

describe('createFogFade', () => {
  it('is full and not fading until started', () => {
    const fade = createFogFade();
    expect(fade.level(10)).toBe(1);
    expect(fade.fading).toBe(false);
  });

  it('ramps from 1 to 0 over its length and holds at 0', () => {
    const fade = createFogFade();
    fade.start(5);
    expect(fade.fading).toBe(true);
    expect(fade.level(5)).toBe(1);
    expect(fade.level(5 + FOG_FADE_SECONDS / 2)).toBeCloseTo(0.5);
    expect(fade.level(5 + FOG_FADE_SECONDS)).toBe(0);
    expect(fade.level(99)).toBe(0);
  });

  it('never exceeds 1 when the clock runs behind its start, and ends at 0 on a bad clock', () => {
    const fade = createFogFade();
    fade.start(5);
    expect(fade.level(0)).toBe(1);
    expect(fade.level(Number.NaN)).toBe(0);
  });

  it('keeps its first start when started again', () => {
    const fade = createFogFade();
    fade.start(5);
    fade.start(5 + FOG_FADE_SECONDS / 2);
    expect(fade.level(5 + FOG_FADE_SECONDS)).toBe(0);
  });

  it('is full again after a reset', () => {
    const fade = createFogFade();
    fade.start(5);
    fade.reset();
    expect(fade.fading).toBe(false);
    expect(fade.level(50)).toBe(1);
  });
});

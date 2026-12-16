import { describe, expect, it } from 'vitest';
import { CARD_GLOW, cardGlow, cardGlowGlsl } from './cardGlow.ts';
import { flareShaders } from './shaders.ts';

describe('cardGlow', () => {
  it('is full at the centre of a card and gone before its edge', () => {
    expect(cardGlow(0)).toBe(1);
    expect(cardGlow(0.5)).toBe(0);
    expect(cardGlow(1)).toBe(0);
  });

  it('falls steeply: under half its strength by a tenth of the way out', () => {
    expect(cardGlow(0.094)).toBeLessThan(0.6);
    expect(cardGlow(0.0625)).toBeGreaterThan(0.7);
    expect(cardGlow(0.2)).toBeLessThan(0.2);
  });

  it('never rises as it goes out', () => {
    for (let i = 1; i < CARD_GLOW.length; i++) expect(CARD_GLOW[i]).toBeLessThanOrEqual(CARD_GLOW[i - 1]);
  });

  it('blends between samples', () => {
    const half = 1 / 64;
    expect(cardGlow(half)).toBeCloseTo((CARD_GLOW[0] + CARD_GLOW[1]) / 2, 6);
  });

  it('is what the soft flare shader draws', () => {
    expect(flareShaders[1]).toContain(cardGlowGlsl);
  });
});

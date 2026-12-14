import { describe, expect, it } from 'vitest';
import {
  MAX_SPOTLIGHTS,
  packSpotlights,
  readSpotlights,
  SPOTLIGHT_FLOATS,
  SPOTLIGHT_NUMBERS,
} from './spotlights.ts';

const item = (cone: number) => [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9],
  ...[10, 11, 12],
  ...[13, 14, 15],
  ...[16, 17, 18, 19, 20, 21, 22, 23, 24],
  cone,
];

describe('readSpotlights', () => {
  it('keeps sets whose items carry every number', () => {
    const sets = [{ cone: 'c', glow: 'g', zOffset: 0, items: [item(0)] }];
    expect(readSpotlights(sets)).toEqual(sets);
  });

  it('is empty for anything else', () => {
    expect(readSpotlights(null)).toEqual([]);
    expect(readSpotlights([{ cone: 'c', glow: 'g', zOffset: 0, items: [[1, 2]] }])).toEqual([]);
    expect(readSpotlights([{ cone: 1, glow: 'g', zOffset: 0, items: [] }])).toEqual([]);
  });

  it('agrees with the pipeline on the numbers an item carries', () => {
    expect(item(0)).toHaveLength(SPOTLIGHT_NUMBERS);
  });
});

describe('packSpotlights', () => {
  it('packs the axes with the place, the sprite scale with the bone slot, then the three colours', () => {
    const packed = packSpotlights([item(1), item(-1)], (cone) => (cone === 1 ? 7 : 0));
    expect([...packed.slice(0, SPOTLIGHT_FLOATS)]).toEqual([
      1, 2, 3, 10, 4, 5, 6, 11, 7, 8, 9, 12, 13, 14, 15, 7, 16, 17, 18, 0, 19, 20, 21, 0, 22, 23,
      24, 0,
    ]);
    expect(packed[SPOTLIGHT_FLOATS + 15]).toBe(0);
  });

  it('keeps as many as a hull may carry', () => {
    const many = Array.from({ length: MAX_SPOTLIGHTS + 2 }, () => item(-1));
    expect(packSpotlights(many, () => 0)).toHaveLength(MAX_SPOTLIGHTS * SPOTLIGHT_FLOATS);
  });
});

import { describe, expect, it } from 'vitest';
import {
  BOOSTER_FLOATS,
  SPRITE_FLOATS,
  boosterSprites,
  packBoosters,
  readBoosters,
  type BoosterLook,
} from './boosters.ts';

const look: BoosterLook = {
  glowScale: 10,
  symHaloScale: 8,
  haloScale: [35, 2],
  glowColor: [0.1, 0.2, 0.3, 1],
  warpGlowColor: [0.3, 0.2, 0.1, 0],
  haloColor: [0.4, 0.5, 0.6, 1],
  warpHaloColor: [0.6, 0.5, 0.4, 0],
  color: [15, 8, 5, 0],
  warpColor: [9, 13, 12, 0],
  noise: [0.5, 2],
  warpNoise: [-0.25, 6],
  scale: [1, 1, 1],
  atlas: [256, 8],
  shape: 'shape',
  gradient: 'gradient',
};
const row = (x: number, half: number, length: number, engine = -1) => [
  x,
  0,
  -0.5,
  half,
  0,
  0,
  0,
  half / 2,
  0,
  0,
  0,
  length,
  3,
  engine,
];

describe('boosterSprites', () => {
  it("adds the game's glow, round halo and flat halo a little behind each booster", () => {
    const sprites = boosterSprites([row(0.1, 0.06, 0.2, 2)], look, 100);
    expect(sprites).toHaveLength(3 * SPRITE_FLOATS);
    const [glow, round, flat] = [0, 1, 2].map((i) =>
      Array.from(sprites.slice(i * SPRITE_FLOATS, (i + 1) * SPRITE_FLOATS))
    );
    expect(glow.slice(0, 3)).toEqual([expect.closeTo(0.1, 6), 0, expect.closeTo(-0.525, 6)]);
    expect(round![2]).toBeCloseTo(-0.53, 6);
    expect(flat![2]).toBeCloseTo(-0.5301, 6);
    expect(glow.slice(3, 5).map((v) => +v.toFixed(5))).toEqual([0.6, 0.6]);
    expect(round!.slice(3, 5).map((v) => +v.toFixed(5))).toEqual([0.48, 0.48]);
    expect(flat!.slice(3, 5).map((v) => +v.toFixed(5))).toEqual([2.1, 0.12]);
    expect(glow[5]).toBeGreaterThanOrEqual(0);
    expect(glow[5]).toBeLessThan(0.7);
    expect(round![5]).toBeCloseTo(glow[5]! + 1, 5);
    expect(flat![5]).toBeCloseTo(glow[5]! + 1, 5);
    expect([glow[6], round![6], flat![6]]).toEqual([0, 1, 1]);
    expect(glow[7]).toBe(2);
  });

  it('pulls the sprites in for a booster under 3 m across', () => {
    const sprites = boosterSprites([row(0, 0.01, 0.1)], look, 100);
    expect(sprites[2]).toBeCloseTo(-0.5 - (2.5 * (1 / 3)) / 100, 6);
  });
});

describe('packBoosters', () => {
  it('lays each booster out as its frame, its atlas cell, a phase and the engine it follows', () => {
    const packed = packBoosters([row(0.1, 0.06, 0.2, 1)]);
    expect(packed).toHaveLength(16);
    expect(Array.from(packed.slice(0, 12))).toEqual(
      row(0.1, 0.06, 0.2).slice(0, 12).map((v) => Math.fround(v))
    );
    expect(packed[12]).toBe(3);
    expect(packed[13]).toBeGreaterThanOrEqual(0);
    expect(packed[13]).toBeLessThan(1);
    expect(packed[14]).toBe(1);
  });
});

describe('readBoosters', () => {
  const looks = {
    sprite: 'sprite',
    glowNoise: [0.5],
    flameNoise: [0.25, 0.5, 0.75],
    races: { minmatar: look },
  };
  it("joins the hull's boosters with the look of the race the faction wears", () => {
    const entry = { items: [row(0, 0.01, 0.1)], races: { minmatarbase: 'minmatar' } };
    expect(readBoosters(entry, looks, 'minmatarbase')).toEqual({
      items: entry.items,
      look,
      sprite: 'sprite',
      shape: 'shape',
      gradient: 'gradient',
      glowNoise: [0.5],
      flameNoise: [0.25, 0.5, 0.75],
    });
  });

  it('is null when anything it needs is missing or malformed', () => {
    const entry = { items: [row(0, 0.01, 0.1)], races: { minmatarbase: 'minmatar' } };
    expect(readBoosters(entry, looks, 'amarrbase')).toBeNull();
    expect(readBoosters(undefined, looks, 'minmatarbase')).toBeNull();
    expect(readBoosters(entry, undefined, 'minmatarbase')).toBeNull();
    expect(readBoosters({ ...entry, items: [[1, 2]] }, looks, 'minmatarbase')).toBeNull();
    expect(readBoosters({ ...entry, items: [] }, looks, 'minmatarbase')).toBeNull();
    expect(row(0, 0, 0)).toHaveLength(BOOSTER_FLOATS);
  });
});

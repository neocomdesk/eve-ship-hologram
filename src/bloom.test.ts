import { describe, expect, it } from 'vitest';
import { BLOOM, BLOOM_WHITE, bloomLevels, gaussianTaps } from './bloom.ts';

const pairs = (taps: Float32Array) =>
  Array.from({ length: taps.length / 2 }, (_, i) => [taps[i * 2]!, taps[i * 2 + 1]!] as const);

describe('gaussianTaps', () => {
  it('folds two pixels into each tap, symmetric, summing to one on screen', () => {
    const taps = pairs(gaussianTaps(6.48, 1 / 540));
    expect(taps).toHaveLength(8);
    const total = taps.reduce((sum, [weight]) => sum + weight, 0);
    expect(total).toBeCloseTo(1, 5);
    const offsets = taps.map(([, offset]) => offset * 540);
    expect(offsets[0]).toBeGreaterThan(-7);
    expect(offsets.at(-1)).toBeCloseTo(7, 4);
  });

  it('counts the taps that fall off the picture, so the edge darkens', () => {
    const wide = pairs(gaussianTaps(82, 1 / 32));
    const total = wide.reduce((sum, [weight]) => sum + weight, 0);
    expect(total).toBeLessThan(1);
    expect(wide.every(([, offset]) => Math.abs(offset) <= 1)).toBe(true);
    expect(wide.length % 2).toBe(0);
  });

  it('matches CCP for a radius of one pixel', () => {
    const g = (x: number) => Math.exp((-Math.PI * 5 * x * x) / 1);
    const left = g(-1) + g(0);
    const right = g(1);
    const sum = left + right;
    expect(pairs(gaussianTaps(1, 0.5))).toEqual([
      [Math.fround(left / sum), Math.fround((-1 + g(0) / left) * 0.5)],
      [Math.fround(right / sum), 0.5],
    ]);
  });
});

describe('bloomLevels', () => {
  it('halves six times from half size, each with its own radius and tint', () => {
    const levels = bloomLevels(1440, 900);
    expect(levels.map(({ width, height }) => [width, height])).toEqual([
      [720, 450],
      [360, 225],
      [180, 112],
      [90, 56],
      [45, 28],
      [22, 14],
    ]);
    expect(levels[0]!.tint).toBeCloseTo((0.3465 * 0.2) / 6, 6);
    expect(levels[5]!.tint).toBeCloseTo((0.061 * 0.2) / 6, 6);
    expect(levels[3]!.horizontal.length % 4).toBe(0);
  });

  it('stops when a level would be empty', () => {
    expect(bloomLevels(40, 8)).toHaveLength(3);
    expect(BLOOM.threshold).toBe(0);
    expect(BLOOM_WHITE).toBeCloseTo(0.51357, 5);
  });
});

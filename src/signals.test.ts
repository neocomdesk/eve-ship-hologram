import { describe, expect, it } from 'vitest';
import { keyedAt, noiseAt, signalAt } from './signals.ts';

const at = (signal: unknown, time: number) => signalAt(signal)!(time);

describe('noiseAt', () => {
  it('is a half wherever the lattice is', () => {
    expect([0, 1, 7, 255, 256].map((x) => noiseAt(x, 1, 1, 1))).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]);
  });

  it('takes its slopes from the seed the engine takes', () => {
    const slope = (cell: number) => (noiseAt(cell + 1e-6, 1, 1, 1) - 0.5) * 2e6;
    const first = ((2357136044 % 512) - 256) / 256;
    const second = ((2546248239 % 512) - 256) / 256;
    expect(slope(0)).toBeCloseTo(first, 3);
    expect(slope(1)).toBeCloseTo(second, 3);
  });

  it('comes round every 256 and has no step where it does', () => {
    expect(noiseAt(300.3, 1, 2, 1)).toBeCloseTo(noiseAt(44.3, 1, 2, 1), 10);
    expect(noiseAt(255.99999, 1, 1, 1)).toBeCloseTo(noiseAt(0, 1, 1, 1), 4);
  });

  it('adds octaves that shrink by the damping and quicken by the frequency', () => {
    const one = (x: number) => noiseAt(x, 1, 1, 1) * 2 - 1;
    expect(noiseAt(3.3, 2, 3, 2)).toBeCloseTo((one(3.3) + one(9.9) / 2 + 1) / 2, 10);
  });
});

describe('keyedAt', () => {
  it('runs straight between keys and holds past the ends', () => {
    expect([-1, 0.5, 9].map((time) => keyedAt([0, 1, 1, 3], time, false))).toEqual([1, 2, 3]);
  });

  it('comes round when it loops, before its start too', () => {
    expect(keyedAt([0, 0, 2, 4], 2.5, true)).toBe(1);
    expect(keyedAt([0, 0, 2, 4], -0.5, true)).toBe(3);
  });

  it('steps where two keys share a time', () => {
    const blink = [0, 0, 1, 0, 1, 5, 2, 5];
    expect([0.99, 1, 1.5].map((time) => keyedAt(blink, time, true))).toEqual([0, 5, 5]);
  });
});

describe('signalAt', () => {
  it('reads numbers, time and what is made of them', () => {
    expect(at(['+', ['*', 't', 2], 1], 3)).toBe(7);
    expect(at(['?', ['<', 't', 1], 5, 6], 0)).toBe(5);
    expect(at(['max', ['sin', 't'], 0], -1)).toBe(0);
    expect([at(['min', 3, 't'], 2), at(['max', -3, 't'], -2)]).toEqual([2, -2]);
    expect(at(['loop', [0, 0, 2, 4], ['*', 't', 0.5]], 5)).toBe(1);
  });

  it('refuses what it does not know', () => {
    const odd = [null, 'x', [], ['nope', 1], ['loop', [0, 1], 't'], ['+', 1, ['nope']], [['+'], 1]];
    expect(odd.map(signalAt)).toEqual(odd.map(() => null));
    expect(signalAt(['constructor', 1])).toBeNull();
  });
});

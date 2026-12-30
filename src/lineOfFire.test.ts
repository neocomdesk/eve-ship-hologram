import { describe, expect, it } from 'vitest';
import { lineOfFire } from './lineOfFire.ts';

const wall = (z: number) => ({
  vertexData: Float32Array.from(
    [
      [-5, -5],
      [5, -5],
      [0, 5],
    ].flatMap(([x, y]) => [x!, y!, z, 0, 0, 1, 0, 0])
  ),
  indices: Uint32Array.from([0, 1, 2]),
});

describe('lineOfFire', () => {
  it('is blocked by the hull between the muzzle and the target, from either side', () => {
    const clear = lineOfFire(wall(10));
    expect(clear([0, 0, 0], [0, 0, 100])).toBe(false);
    expect(clear([0, 0, 100], [0, 0, 0])).toBe(false);
    expect(clear([0, 0, 0], [1, 1, 100])).toBe(false);
  });

  it('is clear past the hull, away from it and short of it', () => {
    const clear = lineOfFire(wall(10));
    expect(clear([20, 0, 0], [20, 0, 100])).toBe(true);
    expect(clear([0, 0, 20], [0, 0, 100])).toBe(true);
    expect(clear([0, 0, 0], [0, 0, 5])).toBe(true);
  });

  it('does not count the plate the muzzle stands in, and works straight up', () => {
    const clear = lineOfFire(wall(0.2));
    expect(clear([0, 0, 0], [0, 0, 100])).toBe(true);
    expect(clear([0, 0, 0], [0, 100, 0])).toBe(true);
  });
});

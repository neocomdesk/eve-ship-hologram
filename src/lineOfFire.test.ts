import { describe, expect, it } from 'vitest';
import { lineOfFire } from './lineOfFire.ts';
import { placedVertices } from './pose.ts';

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

  it('follows a hull part that turns and slides, as if its corners were placed anew', () => {
    const plates = [wall(10), wall(20), wall(30)];
    const vertexData = Float32Array.from(plates.flatMap((plate) => [...plate.vertexData]));
    const indices = Uint32Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const bones = Uint8Array.from([0, 0, 0, 1, 1, 1, 2, 2, 2]);
    const clear = lineOfFire({ vertexData, indices });
    const said = new Set<boolean>();
    for (let step = 0; step < 60; step++) {
      const half = step / 9;
      const pose = {
        bones,
        turns: Float32Array.from([
          ...[0, 0, 0, 1],
          ...[0, Math.sin(half), 0, Math.cos(half)],
          ...[Math.sin(half) * 0.6, 0, Math.sin(half) * 0.8, Math.cos(half)],
        ]),
        shifts: Float32Array.from([0, 0, 0, step - 30, 0, 4, 0, step / 4, -9]),
      };
      const placed = lineOfFire({ vertexData: placedVertices(pose, vertexData, 8), indices });
      for (const to of [[90, 3, 40], [-80, -20, 90], [4, 60, 100]]) {
        const from = [step / 8 - 4, 6, 1];
        expect(clear(from, to, pose)).toBe(placed(from, to));
        said.add(clear(from, to, pose));
      }
    }
    expect(said.size).toBe(2);
  });
});

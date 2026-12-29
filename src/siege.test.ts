import { describe, expect, it } from 'vitest';
import { withSiege, type SiegeEntry } from './siege.ts';
import type { IdlePose } from './skin.ts';
import { unpackMoves } from './moves.ts';

const row = (x: number) => [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 30000, 0, x, 0, 0];
const idle = (moves: IdlePose['moves']): IdlePose => ({
  spins: null,
  moves,
  lights: [],
  engines: [],
  cones: [],
});
const siege: SiegeEntry = {
  unit: 0.5,
  from: [1, 0],
  bones: [2, 3],
  riders: [],
  'rest>warp': [row(1), row(2)],
  warp: [row(3), row(4)],
  'warp>rest': [row(5), row(6)],
  vertices: [1, 1, 2, 1, 3, 1],
};
const released = { unit: 0.5, bones: [row(7)], vertices: [1, 2, 0, 1], carries: [1, 0, 0, 1, 2] };
const warps = {
  bones: [1],
  riders: [1],
  'rest>warp': [row(8)],
  warp: [row(9)],
  'warp>rest': [row(10)],
};

describe('withSiege', () => {
  it('gives each new part the idle and warp rows of the part it came from', () => {
    const { pose, warps: warped } = withSiege(idle(released), warps, siege);
    expect(pose.moves?.bones.slice(0, 2)).toEqual([row(7), row(7)]);
    expect(pose.moves?.bones[2]).toEqual(row(0));
    expect(pose.moves?.carries).toEqual([1, 0, 0, 1, 2, 2, 0, 0, 1, 2]);
    expect(pose.moves?.vertices).toEqual(siege.vertices);
    expect(warped).toMatchObject({ bones: [1, 2], riders: [1, 2], warp: [row(9), row(9)] });
    expect(unpackMoves(pose.moves, 3, 0)).not.toBeNull();
  });

  it('poses a hull that had no moving parts, its idle pose still', () => {
    const { pose, warps: warped } = withSiege(idle(null), null, { ...siege, from: [0, 0, 0] });
    expect(pose.moves?.bones).toEqual([row(0), row(0), row(0)]);
    expect(unpackMoves(pose.moves, 3, 0)).not.toBeNull();
    expect(warped).toBeNull();
  });

  it('leaves the pose alone when the entry does not fit the hull', () => {
    const released = idle(null);
    expect(withSiege(released, null, { ...siege, from: [4] }).pose).toBe(released);
  });
});

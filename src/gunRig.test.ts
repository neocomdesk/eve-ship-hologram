import { describe, expect, it } from 'vitest';
import { bears, createGunRig } from './gunRig.ts';
import { gun } from './testGuns.ts';

const near = (found: ArrayLike<number>, wanted: number[]) =>
  wanted.forEach((value, i) => expect(found[i]).toBeCloseTo(value, 5));

describe('createGunRig', () => {
  const weapon = gun();
  const { active } = weapon.rig;

  it('stands as the clip has it until it tracks', () => {
    const rig = createGunRig(weapon);
    rig.pose([1, 0, 0], 0, active, 0);
    near(rig.muzzle(0), [0, 2, 2]);
    near(rig.facing(0), [0, 0, 1]);
    near(rig.turns.subarray(4, 12), [0, 0, 0, 1, 0, 0, 0, 1]);
    near(rig.shifts.subarray(3, 9), [0, 0, 0, 0, 0, 0]);
  });

  it('turns on its base and raises its barrel to the target', () => {
    const rig = createGunRig(weapon);
    rig.pose([5, 0, 0], 1, active, 0);
    near(rig.facing(0), [1, 0, 0]);
    near(rig.muzzle(0), [2, 2, 0]);
    rig.pose([0, 1, 1], 1, active, 0);
    near(rig.facing(0), [0, Math.SQRT1_2, Math.SQRT1_2]);
  });

  it('keeps the barrel within its range, and turns half way while tracking', () => {
    const rig = createGunRig(weapon);
    rig.pose([0, -1, 1], 1, active, 0);
    near(rig.facing(0), [0, 0, 1]);
    rig.pose([1, 0, 0], 0.5, active, 0);
    near(rig.facing(0), [Math.SQRT1_2, 0, Math.SQRT1_2]);
  });
});

describe('bears', () => {
  it('is within the barrel range, with a little slack', () => {
    expect(bears(gun(), [0, 1, 1])).toBe(true);
    expect(bears(gun(), [0, -0.04, 1])).toBe(true);
    expect(bears(gun(), [0, -0.2, 1])).toBe(false);
  });
});

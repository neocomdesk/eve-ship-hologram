import { describe, expect, it } from 'vitest';
import { isMotion, loopAt, packedMotion } from './motion.ts';

const motion = {
  maps: ['a', 'b', 'c'],
  atlas: [4, 4, 1, 1],
  colors: [0, 1, 2, 0],
  time: 0.5,
  interpolate: 1,
  ramp: 1,
};

describe('loopAt', () => {
  const loop = { length: 2, rows: [[0, 0], [1, 1], [2, 0]] };

  it('reads a straight line between rows and starts over after its length', () => {
    expect(loopAt(loop, 0.5)).toBeCloseTo(0.5);
    expect(loopAt(loop, 3.5)).toBeCloseTo(0.5);
  });
});

describe('isMotion', () => {
  it('takes a motion with and without a clock', () => {
    expect(isMotion(motion)).toBe(true);
    expect(isMotion({ ...motion, clock: { length: 1, rows: [[0, 0], [1, 1]] } })).toBe(true);
  });

  it('refuses a motion with a missing map or a clock of one row', () => {
    expect(isMotion({ ...motion, maps: ['a', 'b'] })).toBe(false);
    expect(isMotion({ ...motion, clock: { length: 1, rows: [[0, 0]] } })).toBe(false);
  });

  it('packs the maps in order', () => {
    expect(packedMotion(motion)?.maps).toEqual(['a', 'b', 'c']);
    expect(packedMotion()).toBeNull();
  });
});

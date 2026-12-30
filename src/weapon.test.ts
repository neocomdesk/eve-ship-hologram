import { describe, expect, it } from 'vitest';
import { gun } from './testGuns.ts';
import { gunVertices, keyedValue, lookSeconds, playedLook, readWeapon } from './weapon.ts';

describe('readWeapon', () => {
  it('takes a whole weapon', () => {
    const weapon = gun();
    expect(readWeapon(weapon)).toBe(weapon);
  });

  it('refuses a weapon the viewer cannot run', () => {
    const { rig, look } = gun();
    expect(readWeapon(null)).toBeNull();
    expect(readWeapon({ ...gun(), look: { ...look, kind: 'plasma' } })).toBeNull();
    expect(readWeapon({ ...gun(), look: { ...look, maps: ['cloud'] } })).toBeNull();
    expect(readWeapon({ ...gun(), rig: { ...rig, muzzles: [] } })).toBeNull();
    expect(readWeapon({ ...gun(), rig: { ...rig, muzzles: [9] } })).toBeNull();
    expect(readWeapon({ ...gun(), rig: { ...rig, fires: [] } })).toBeNull();
  });
});

describe('gunVertices', () => {
  it('spreads the runs over the vertices, or fails when they do not fit', () => {
    expect(gunVertices(gun().rig, 4)).toEqual(Uint8Array.from([1, 1, 2, 2]));
    expect(gunVertices(gun().rig, 5)).toBeNull();
  });
});

describe('keyedValue', () => {
  it('holds the ends, steps, runs straight and follows tangents', () => {
    expect(keyedValue([[1, 3, 0, 0, 1], [2, 5, 0, 0, 1]], 0)).toBe(3);
    expect(keyedValue([[1, 3, 0, 0, 1], [2, 5, 0, 0, 1]], 1.5)).toBe(4);
    expect(keyedValue([[1, 3, 0, 0, 1], [2, 5, 0, 0, 1]], 9)).toBe(5);
    expect(keyedValue([[0, 1, 0, 0, 0], [1, 2, 0, 0, 0]], 0.9)).toBe(1);
    expect(keyedValue([[0, 0, 0, 0, 2], [1, 1, 0, 0, 2]], 0.25)).toBeCloseTo(0.15625);
    expect(keyedValue([[0, 0, 0, 2, 2], [2, 0, 0, 0, 2]], 0.5)).toBeCloseTo(0.5625);
    expect(keyedValue([], 1)).toBe(0);
  });
});

describe('playedLook', () => {
  it('drives the constants of its own stretch and of the others', () => {
    const { look } = gun();
    const [first] = look.stretches;
    const at = playedLook({
      ...look,
      stretches: [
        { ...first!, curves: [...first!.curves, { ...first!.curves[0]!, at: 1, column: -1 }] },
        { ...first!, delay: 0.5, curves: [] },
      ],
    });
    const [own, other] = at(0.75);
    expect(own!.time).toBe(0.75);
    expect(other!.time).toBe(0.25);
    expect([...own!.constants.subarray(0, 4)]).toEqual([2.5, 0, 0, 0]);
    expect([...other!.constants.subarray(0, 4)]).toEqual([2.5, 2.5, 2.5, 2.5]);
  });

  it('drives the light at the muzzle', () => {
    const { look } = gun();
    const light = { at: [0, 0, 0], radius: 20, color: [1, 1, 1], brightness: 1, noise: [] };
    const at = playedLook({
      ...look,
      stretches: [
        {
          ...look.stretches[0]!,
          light,
          curves: [
            { to: 'brightness', scale: 2, keys: [[[0, 1, 0, 0, 1], [1, 0, 0, 0, 1]]] },
            { to: 'color', scale: 1, value: [1, 0.5, 0, 1] },
          ],
        },
      ],
    });
    expect(at(0.5)[0]!.light).toEqual({ brightness: 1, color: [1, 0.5, 0] });
  });
});

describe('lookSeconds', () => {
  it('ends with the longest curve, or when the file says', () => {
    const { look } = gun();
    expect(lookSeconds(look)).toBe(1.5);
    expect(lookSeconds({ ...look, duration: 6 })).toBe(6);
  });
});

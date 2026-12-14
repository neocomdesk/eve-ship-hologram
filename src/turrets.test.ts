import { describe, expect, it } from 'vitest';
import {
  determinant,
  INSTANCE_FLOATS,
  mountRows,
  normalMatrix,
  packMounts,
  turretPlacements,
  type TurretIndex,
  type TurretMounts,
} from './turrets.ts';

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const at = (x: number) => [...IDENTITY.slice(0, 12), x, 0, 0, 1];
const mount = (group: number, x: number, part = 0) => [group, part, ...at(x)];

const mounts: TurretMounts = {
  locator_turret_: [mount(1, 1), mount(1, 2), mount(2, 3), mount(2, 4), mount(3, 5)],
  locator_launcher_: [mount(2, 9)],
};
const index: TurretIndex = {
  types: { 486: 0, 2410: 1, 3057: 0 },
  models: [
    { mesh: 'gun', set: 'g', clip: -0.5, locator: 'locator_turret_' },
    { mesh: 'launcher', set: 'l', clip: -1, locator: 'locator_launcher_' },
  ],
};
const xs = (rows: number[][]) => rows.map((row) => row[14]);

describe('mountRows', () => {
  it('puts high slot i on every letter of locator group i + 1', () => {
    expect(xs(mountRows(mounts, 'locator_turret_', 0))).toEqual([1, 2]);
    expect(xs(mountRows(mounts, 'locator_turret_', 1))).toEqual([3, 4]);
  });

  it("uses the model's own locator group where the hull has it, else the turret group", () => {
    expect(xs(mountRows(mounts, 'locator_launcher_', 1))).toEqual([9]);
    expect(xs(mountRows(mounts, 'locator_launcher_', 0))).toEqual([1, 2]);
  });

  it('is empty past the groups the hull has, and skips malformed rows', () => {
    expect(mountRows(mounts, 'locator_turret_', 7)).toEqual([]);
    expect(mountRows({ locator_turret_: [[1, 0, 1]] }, 'locator_turret_', 0)).toEqual([]);
    expect(mountRows({}, 'locator_turret_', 0)).toEqual([]);
  });
});

describe('turretPlacements', () => {
  it('uses the slot index, not the order of the turret modules', () => {
    const placed = turretPlacements([12265, 486], index, mounts);
    expect([...placed.keys()]).toEqual([0]);
    expect(xs(placed.get(0)!)).toEqual([3, 4]);
  });

  it('gathers every slot of one model into its instances', () => {
    const placed = turretPlacements([486, null, 3057, undefined], index, mounts);
    expect(xs(placed.get(0)!)).toEqual([1, 2, 5]);
  });

  it('draws nothing for an unknown type, an empty slot or a slot past the mounts', () => {
    expect(turretPlacements([null, 999, null, null, 486], index, mounts).size).toBe(0);
  });
});

describe('normalMatrix', () => {
  const apply = (n: Float32Array, v: number[]) =>
    [0, 1, 2].map((row) => n[row]! * v[0]! + n[3 + row]! * v[1]! + n[6 + row]! * v[2]!);

  it('is the rotation itself for a rotation scaled evenly, up to length', () => {
    const scaled = [0, 1.3, 0, 0, -1.3, 0, 0, 0, 0, 0, 1.3, 0, 0, 0, 0, 1];
    const n = new Float32Array(9);
    normalMatrix(scaled, n);
    const turned = apply(n, [1, 0, 0]);
    const length = Math.hypot(...turned);
    expect(turned.map((value) => value / length)).toEqual([0, expect.closeTo(1), 0]);
  });

  it('keeps a normal perpendicular to a stretched surface', () => {
    const stretched = [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const n = new Float32Array(9);
    normalMatrix(stretched, n);
    const normal = apply(n, [1, 1, 0]);
    const tangent = [1 * 1, 2 * -1, 0];
    expect(normal[0]! * tangent[0]! + normal[1]! * tangent[1]!).toBeCloseTo(0);
  });

  it('flips with a mirrored matrix so a normal still points out', () => {
    const mirrored = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const n = new Float32Array(9);
    normalMatrix(mirrored, n);
    expect(apply(n, [1, 0, 0])).toEqual([-1, 0, 0]);
    expect(determinant(mirrored)).toBe(-1);
  });
});

describe('packMounts', () => {
  it('packs matrix, normal matrix and part, mirrored instances last', () => {
    const mirrored = [1, 4, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 7, 0, 0, 1];
    const packed = packMounts([mirrored, mount(1, 2, 3)]);
    expect(packed.count).toBe(2);
    expect(packed.mirrored).toBe(1);
    expect(packed.data).toHaveLength(2 * INSTANCE_FLOATS);
    expect(packed.data[12]).toBe(2);
    expect(packed.data[25]).toBe(3);
    expect(packed.data[INSTANCE_FLOATS + 12]).toBe(7);
    expect(packed.data[INSTANCE_FLOATS + 16]).toBe(-1);
    expect(packed.data[INSTANCE_FLOATS + 25]).toBe(4);
  });

  it('holds a part past the bones a hull may carry still', () => {
    expect(packMounts([mount(1, 0, 999)]).data[25]).toBe(0);
  });
});

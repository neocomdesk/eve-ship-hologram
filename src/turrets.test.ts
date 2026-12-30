import { describe, expect, it } from "vitest";
import {
  determinant,
  MAX_TURRET_BONES,
  turretPoser,
  INSTANCE_FLOATS,
  mountRows,
  normalMatrix,
  packMounts,
  turretPlacements,
  fittedMounts,
  type SubsystemEntry,
  type TurretIndex,
  type TurretMounts,
} from "./turrets.ts";

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const at = (x: number) => [...IDENTITY.slice(0, 12), x, 0, 0, 1];
const mount = (group: number, x: number, part = 0) => [group, part, ...at(x)];

const mounts: TurretMounts = {
  locator_turret_: [
    mount(1, 1),
    mount(1, 2),
    mount(2, 3),
    mount(2, 4),
    mount(3, 5),
  ],
  locator_launcher_: [mount(2, 9)],
};
const index: TurretIndex = {
  types: { 486: 0, 2410: 1, 3057: 0 },
  models: [
    { mesh: "gun", set: "g", clip: -0.5, locator: "locator_turret_" },
    { mesh: "launcher", set: "l", clip: -1, locator: "locator_launcher_" },
  ],
};
const xs = (rows: number[][]) => rows.map((row) => row[14]);

describe("mountRows", () => {
  it("puts high slot i on every letter of locator group i + 1", () => {
    expect(xs(mountRows(mounts, "locator_turret_", 0))).toEqual([1, 2]);
    expect(xs(mountRows(mounts, "locator_turret_", 1))).toEqual([3, 4]);
  });

  it("uses the model's own locator group where the hull has the kind, else the turret group", () => {
    expect(xs(mountRows(mounts, "locator_launcher_", 5, 1))).toEqual([9]);
    expect(xs(mountRows(mounts, "locator_launcher_", 0, 0))).toEqual([]);
    expect(
      xs(
        mountRows(
          { locator_turret_: mounts.locator_turret_! },
          "locator_launcher_",
          1,
        ),
      ),
    ).toEqual([3, 4]);
  });

  it("is empty past the groups the hull has, and skips malformed rows", () => {
    expect(mountRows(mounts, "locator_turret_", 7)).toEqual([]);
    expect(
      mountRows({ locator_turret_: [[1, 0, 1]] }, "locator_turret_", 0),
    ).toEqual([]);
    expect(mountRows({}, "locator_turret_", 0)).toEqual([]);
  });
});

describe("turretPlacements", () => {
  it("counts each kind of weapon on its own, skipping other modules", () => {
    const placed = turretPlacements([12265, 486], index, mounts);
    expect([...placed.keys()]).toEqual([0]);
    expect(xs(placed.get(0)!.rows)).toEqual([1, 2]);
  });

  it("numbers launchers by launcher order, not by high slot", () => {
    const own = { ...mounts, locator_launcher_: [mount(1, 7), mount(2, 9)] };
    const placed = turretPlacements([486, 486, 2410, 2410], index, own);
    expect(xs(placed.get(0)!.rows)).toEqual([1, 2, 3, 4]);
    expect(xs(placed.get(1)!.rows)).toEqual([7, 9]);
  });

  it("puts the first bomb launcher on locator_bomb_ group 1 in any slot", () => {
    const bombs: TurretIndex = {
      ...index,
      types: { ...index.types, 27914: 2 },
      models: [
        ...index.models,
        { mesh: "bomb", set: "b", clip: -1, locator: "locator_bomb_" },
      ],
    };
    const own = { ...mounts, locator_bomb_: [mount(1, 6)] };
    expect(
      xs(turretPlacements([2410, 2410, 2410, 27914], bombs, own).get(2)!.rows),
    ).toEqual([6]);
  });

  it("gathers every slot of one model into its instances", () => {
    const placed = turretPlacements(
      [486, null, 3057, undefined],
      index,
      mounts,
    );
    expect(xs(placed.get(0)!.rows)).toEqual([1, 2, 3, 4]);
  });

  it("draws nothing for an unknown type, an empty slot or a slot past the mounts", () => {
    expect(
      turretPlacements(
        [null, 999, null, null, 486, 486, 486, 486],
        index,
        mounts,
      ).size,
    ).toBe(1);
    expect(turretPlacements([null, 999, null, null], index, mounts).size).toBe(
      0,
    );
  });
});

describe("normalMatrix", () => {
  const apply = (n: Float32Array, v: number[]) =>
    [0, 1, 2].map(
      (row) => n[row]! * v[0]! + n[3 + row]! * v[1]! + n[6 + row]! * v[2]!,
    );

  it("is the rotation itself for a rotation scaled evenly, up to length", () => {
    const scaled = [0, 1.3, 0, 0, -1.3, 0, 0, 0, 0, 0, 1.3, 0, 0, 0, 0, 1];
    const n = new Float32Array(9);
    normalMatrix(scaled, n);
    const turned = apply(n, [1, 0, 0]);
    const length = Math.hypot(...turned);
    expect(turned.map((value) => value / length)).toEqual([
      0,
      expect.closeTo(1),
      0,
    ]);
  });

  it("keeps a normal perpendicular to a stretched surface", () => {
    const stretched = [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const n = new Float32Array(9);
    normalMatrix(stretched, n);
    const normal = apply(n, [1, 1, 0]);
    const tangent = [1 * 1, 2 * -1, 0];
    expect(normal[0]! * tangent[0]! + normal[1]! * tangent[1]!).toBeCloseTo(0);
  });

  it("flips with a mirrored matrix so a normal still points out", () => {
    const mirrored = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const n = new Float32Array(9);
    normalMatrix(mirrored, n);
    expect(apply(n, [1, 0, 0])).toEqual([-1, 0, 0]);
    expect(determinant(mirrored)).toBe(-1);
  });
});

describe("packMounts", () => {
  it("packs matrix, normal matrix and part, mirrored instances last", () => {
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

  it("holds a part past the bones a hull may carry still", () => {
    expect(packMounts([mount(1, 0, 999)]).data[25]).toBe(0);
  });
});

describe("turretPoser", () => {
  const still = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0];
  const row = (duration: number, from: number, to: number) => [
    ...[0, 0, 0, duration, 2, 1, 0, 0, 0, 0, 1],
    ...[0, 0, from, 0, 2, 0, to, 0],
  ];
  const entry = {
    moves: { unit: 1, bones: [still], vertices: [1, 3] },
    warp: {
      bones: [1],
      riders: [],
      warp: [[0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 5, 0]],
      "rest>warp": [row(2, 0, 5)],
      "warp>rest": [row(2, 5, 0)],
    },
  };
  const lift = (poser: NonNullable<ReturnType<typeof turretPoser>>) =>
    poser.shifts[3 + 1];

  it("puts every vertex on its bone and starts at the asked pose", () => {
    const poser = turretPoser(entry, 3, "warp")!;
    expect([...poser.bones]).toEqual([1, 1, 1]);
    poser.pose(0, null);
    expect(lift(poser)).toBe(5);
  });

  it("plays the way into warp, then holds the warp pose", () => {
    const poser = turretPoser(entry, 3, "rest")!;
    poser.pose(0, null);
    expect(lift(poser)).toBe(0);
    poser.request("warp", true, 10);
    expect(poser.moving(11)).toBe(true);
    poser.pose(11, null);
    expect(lift(poser)).toBeCloseTo(2.5);
    expect(poser.moving(12.5)).toBe(false);
    poser.pose(12.5, null);
    expect(lift(poser)).toBe(5);
  });

  it("jumps without animation", () => {
    const poser = turretPoser(entry, 3, "rest")!;
    poser.request("warp", false, 10);
    expect(poser.moving(10)).toBe(false);
    poser.pose(10, null);
    expect(lift(poser)).toBe(5);
  });

  it("refuses a pose with too many bones or a broken entry", () => {
    const many = {
      moves: { ...entry.moves, bones: Array(MAX_TURRET_BONES + 1).fill(still) },
    };
    expect(turretPoser(many, 3, "rest")).toBeNull();
    expect(
      turretPoser({ moves: { ...entry.moves, vertices: [1, 2] } }, 3, "rest"),
    ).toBeNull();
    expect(turretPoser(null, 3, "rest")).toBeNull();
  });

  it("keeps the rest pose when the warp clips are unreadable", () => {
    const poser = turretPoser({ ...entry, warp: { bones: [1] } }, 3, "warp")!;
    poser.pose(0, null);
    expect(lift(poser)).toBe(0);
  });
});

describe("fittedMounts", () => {
  const entry = (x: number, next: number[] | null): SubsystemEntry => ({
    next,
    mounts: { locator_turret_: [mount(1, x)] },
  });
  const entries = new Map<string, SubsystemEntry>([
    ["ab_t3_s1v1", entry(1, [10, 0, 0])],
    ["ab_t3_s2v2", entry(2, [100, 0, 0])],
    ["ab_t3_s3v1", entry(3, null)],
    ["cd_t3_s3v1", entry(99, null)],
  ]);

  it("shifts each subsystem by what the ones before it carry, whatever order they are given", () => {
    const placed = fittedMounts(
      "ab_t3",
      ["ab_t3_s3v1", "ab_t3_s1v1", "ab_t3_s2v2"],
      entries,
    );
    expect(xs(placed.locator_turret_!)).toEqual([1, 12, 113]);
  });

  it("ignores a subsystem of another hull, an unknown one, and a second one for a slot", () => {
    const placed = fittedMounts(
      "ab_t3",
      ["cd_t3_s3v1", "ab_t3_s9v9", "ab_t3_s1v1", "ab_t3_s1v2"],
      entries,
    );
    expect(xs(placed.locator_turret_!)).toEqual([1]);
  });

  it("is empty with nothing fitted", () => {
    expect(fittedMounts("ab_t3", [], entries)).toEqual({});
  });
});

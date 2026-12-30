import { unpackMoves, type MoveEntry } from "./moves.ts";
import { MAX_BONES, MAX_TURRET_BONES } from "./pose.ts";
import {
  isShift,
  overlayParts,
  StanceDirector,
  unpackClips,
  WARP_CLIPS,
  type StanceEntry,
  type WarpKind,
} from "./stances.ts";

export const TURRET_LOCATOR = "locator_turret_";
export { MAX_TURRET_BONES };
export const INSTANCE_FLOATS = 26;
const MOUNT_ROW = 18;

export interface TurretModel {
  mesh: string;
  set: string;
  normal?: string;
  surface?: string;
  clip: number | null;
  locator: string;
  pose?: string;
  weapon?: string;
}

export interface TurretPose {
  moves: MoveEntry;
  warp?: StanceEntry;
}

export interface TurretIndex {
  types: Record<string, number>;
  models: TurretModel[];
  modules?: {
    kinds?: Record<string, number[]>;
    cycles?: Record<string, number>;
    looks?: Record<string, string>;
    files?: Record<string, string>;
  };
}

export interface Placement {
  rows: number[][];
  slots: number[];
}

export type TurretMounts = Record<string, number[][]>;

export type HighSlots = ReadonlyArray<number | null | undefined>;

export interface PackedMounts {
  data: Float32Array<ArrayBuffer>;
  count: number;
  mirrored: number;
  slots: number[];
}

export const isMount = (row: unknown): row is number[] =>
  Array.isArray(row) &&
  row.length === MOUNT_ROW &&
  row.every((value) => typeof value === "number" && Number.isFinite(value));

function groupOf(
  mounts: TurretMounts,
  prefix: string,
  group: number,
): number[][] {
  const rows = mounts[prefix];
  return Array.isArray(rows)
    ? rows.filter((row) => isMount(row) && row[0] === group)
    : [];
}

export function mountRows(
  mounts: TurretMounts,
  locator: string,
  slot: number,
  nth = slot,
): number[][] {
  if (locator === TURRET_LOCATOR) return groupOf(mounts, locator, nth + 1);
  const own = mounts[locator];
  if (Array.isArray(own) && own.some(isMount))
    return groupOf(mounts, locator, nth + 1);
  return groupOf(mounts, TURRET_LOCATOR, slot + 1);
}

export function turretPlacements(
  slots: HighSlots,
  index: TurretIndex,
  mounts: TurretMounts,
): Map<number, Placement> {
  const placed = new Map<number, Placement>();
  const seen = new Map<string, number>();
  slots.forEach((typeId, slot) => {
    if (typeId === null || typeId === undefined) return;
    const model = index.types[typeId];
    const found = model === undefined ? undefined : index.models[model];
    if (model === undefined || !found || typeof found.locator !== "string")
      return;
    const nth = seen.get(found.locator) ?? 0;
    seen.set(found.locator, nth + 1);
    const rows = mountRows(mounts, found.locator, slot, nth).filter((row) => determinant(row, 2) !== 0);
    if (rows.length === 0) return;
    const { rows: before, slots: taken } = placed.get(model) ?? { rows: [], slots: [] };
    placed.set(model, {
      rows: [...before, ...rows],
      slots: [...taken, ...rows.map(() => slot)],
    });
  });
  return placed;
}

export function determinant(m: ArrayLike<number>, at = 0): number {
  return (
    m[at]! * (m[at + 5]! * m[at + 10]! - m[at + 6]! * m[at + 9]!) -
    m[at + 4]! * (m[at + 1]! * m[at + 10]! - m[at + 2]! * m[at + 9]!) +
    m[at + 8]! * (m[at + 1]! * m[at + 6]! - m[at + 2]! * m[at + 5]!)
  );
}

export function normalMatrix(
  m: ArrayLike<number>,
  out: Float32Array,
  at = 0,
): void {
  const det = determinant(m) || 1;
  const [ax, ay, az] = [m[0]!, m[1]!, m[2]!];
  const [bx, by, bz] = [m[4]!, m[5]!, m[6]!];
  const [cx, cy, cz] = [m[8]!, m[9]!, m[10]!];
  out.set(
    [
      (by * cz - bz * cy) / det,
      (bz * cx - bx * cz) / det,
      (bx * cy - by * cx) / det,
      (cy * az - cz * ay) / det,
      (cz * ax - cx * az) / det,
      (cx * ay - cy * ax) / det,
      (ay * bz - az * by) / det,
      (az * bx - ax * bz) / det,
      (ax * by - ay * bx) / det,
    ],
    at,
  );
}

export function packMounts(rows: number[][], slots: number[] = []): PackedMounts {
  const ordered = rows
    .map((row, i) => ({ row, slot: slots[i] ?? -1, mirrored: determinant(row, 2) < 0 }))
    .sort((a, b) => Number(a.mirrored) - Number(b.mirrored));
  const data = new Float32Array(ordered.length * INSTANCE_FLOATS);
  ordered.forEach(({ row }, i) => {
    const at = i * INSTANCE_FLOATS;
    const matrix = row.slice(2);
    data.set(matrix, at);
    normalMatrix(matrix, data, at + 16);
    const bone = row[1]!;
    data[at + 25] =
      Number.isInteger(bone) && bone > 0 && bone <= MAX_BONES ? bone : 0;
  });
  return {
    data,
    count: ordered.length,
    mirrored: ordered.filter(({ mirrored }) => mirrored).length,
    slots: ordered.map(({ slot }) => slot),
  };
}

export type TurretPoser = NonNullable<ReturnType<typeof turretPoser>>;

export function turretPoser(entry: unknown, vertices: number, kind: WarpKind) {
  const { moves, warp } = (entry ?? {}) as Partial<TurretPose>;
  if (
    !moves ||
    !Array.isArray(moves.bones) ||
    moves.bones.length > MAX_TURRET_BONES
  )
    return null;
  const idle = unpackMoves(moves, vertices, 0);
  if (!idle) return null;
  const clips = warp
    ? unpackClips(warp, WARP_CLIPS, moves, vertices, 0, {
        cones: 0,
        engines: 0,
      })
    : null;
  const director = clips
    ? new StanceDirector<WarpKind>(kind, (clip) => clips.lengths.get(clip) ?? 0)
    : null;
  return {
    bones: idle.bones,
    turns: idle.turns,
    shifts: idle.shifts,
    request(to: WarpKind, animate: boolean, starts: number, now?: number) {
      director?.request(to, starts, animate, now);
    },
    moving: (seconds: number) => director?.moving(seconds) ?? false,
    pose(now: number, loop: number | null) {
      idle.pose(loop);
      if (!clips || !director) return;
      const frame = director.frame(now);
      const clip = clips.clips.get(frame.clip);
      if (!clip) return;
      clip.pose(isShift(frame.clip) ? frame.seconds : loop);
      overlayParts(idle, clip, clips.parts, clips.riders);
    },
  };
}

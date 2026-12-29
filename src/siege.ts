import type { MoveEntry } from './moves.ts';
import type { IdlePose } from './skin.ts';
import { WARP_CLIPS, type StanceEntry } from './stances.ts';

export interface SiegeEntry extends StanceEntry {
  unit: number;
  from: number[];
  bones: number[];
  riders: number[];
  vertices: number[];
  lights?: number[];
  cones?: number[];
  engines?: number[];
  mounts?: unknown;
}

const STILL_ROW = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 30000, 0, 0, 0, 0];
const CARRY_GROUP = 5;

const covered = (runs: number[] | undefined) =>
  runs?.reduce((sum, value, i) => (i % 2 === 0 ? sum : sum + value), 0);

function grownWarps(warps: StanceEntry, from: number[], first: number): StanceEntry {
  const parts = warps.bones as number[];
  const added = from.flatMap((part, i) => {
    const at = parts.indexOf(part);
    return at < 0 ? [] : [{ number: first + i, part, at }];
  });
  const riders = (warps.riders ?? []) as number[];
  return {
    bones: [...parts, ...added.map(({ number }) => number)],
    riders: [
      ...riders,
      ...added.flatMap(({ number, part }) => (riders.includes(part) ? [number] : [])),
    ],
    ...Object.fromEntries(
      WARP_CLIPS.map((key) => {
        const rows = warps[key] as number[][];
        return [key, [...rows, ...added.map(({ at }) => rows[at])]];
      })
    ),
  };
}

function grownMoves(idle: IdlePose, siege: SiegeEntry): MoveEntry | null {
  const released = idle.moves?.bones ?? [];
  if (!siege.from.every((part) => part >= 0 && part <= released.length)) return null;
  const carries = idle.moves?.carries ?? [];
  const carried = siege.from.flatMap((part, i) => {
    for (let at = 0; part > 0 && at < carries.length; at += CARRY_GROUP)
      if (carries[at] === part)
        return [released.length + i + 1, ...carries.slice(at + 1, at + CARRY_GROUP)];
    return [];
  });
  const riding = (runs: number[] | undefined, count: number) =>
    covered(runs) === count ? runs : undefined;
  return {
    unit: idle.moves?.unit ?? siege.unit,
    bones: [...released, ...siege.from.map((part) => released[part - 1] ?? STILL_ROW)],
    vertices: siege.vertices,
    lights: siege.lights,
    cones: riding(siege.cones, idle.cones.length),
    engines: riding(siege.engines, idle.engines.length),
    ...(carries.length + carried.length > 0 ? { carries: [...carries, ...carried] } : {}),
  };
}

export function withSiege(idle: IdlePose, warps: StanceEntry | null, siege: SiegeEntry) {
  const moves = idle.spins && !idle.moves ? null : grownMoves(idle, siege);
  if (moves === null) return { pose: idle, warps, fits: false };
  const first = moves.bones.length - siege.from.length + 1;
  return {
    pose: { ...idle, spins: null, moves },
    warps: warps && grownWarps(warps, siege.from, first),
    fits: true,
  };
}

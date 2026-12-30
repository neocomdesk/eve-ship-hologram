import { MAX_TURRET_BONES } from './pose.ts';
import type { GunClip, Keys, Weapon } from './weapon.ts';
import { AIM_ROLES } from './weaponKinds.ts';

const DEGREE = Math.PI / 180;
const PLACE = 8;
const PLAIN_ARM = [1, 0];

const clamp = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));

export const elevationOf = (aim: ArrayLike<number>) =>
  Math.asin(clamp(aim[1]! / (Math.hypot(aim[0]!, aim[1]!, aim[2]!) || 1), -1, 1));

export const BEAR_SLACK = 3 * DEGREE;

export function bears({ aim: { pitch } }: Weapon, aim: ArrayLike<number>): boolean {
  const elevation = elevationOf(aim);
  return (
    elevation >= pitch[2]! * DEGREE - BEAR_SLACK && elevation <= pitch[3]! * DEGREE + BEAR_SLACK
  );
}

function keyAt(keys: Keys, step: number): [Keys[number], Keys[number], number] {
  let key = 0;
  while (key + 1 < keys.length && keys[key + 1]![0]! <= step) key += 1;
  const from = keys[key]!;
  const to = keys[key + 1] ?? from;
  const span = to[0]! - from[0]!;
  return [from, to, span > 0 ? Math.min(1, (step - from[0]!) / span) : 0];
}

function put(
  out: Float64Array,
  at: number,
  [x, y, z, w]: readonly number[],
  px: number,
  py: number,
  pz: number,
  size: number
) {
  const length = Math.hypot(x!, y!, z!, w!) || 1;
  out[at] = x! / length;
  out[at + 1] = y! / length;
  out[at + 2] = z! / length;
  out[at + 3] = w! / length;
  out[at + 4] = px;
  out[at + 5] = py;
  out[at + 6] = pz;
  out[at + 7] = size;
}

const turnedBy = (
  bx: number,
  by: number,
  bz: number,
  bw: number,
  [x, y, z, w]: readonly number[]
) => [
  bw * x! + bx * w! + by * z! - bz * y!,
  bw * y! - bx * z! + by * w! + bz * x!,
  bw * z! + bx * y! - by * x! + bz * w!,
  bw * w! - bx * x! - by * y! - bz * z!,
];

function within(out: Float64Array, at: number, outer: Float64Array, o: number, inner: ArrayLike<number>, i: number) {
  const [x, y, z, w] = [outer[o]!, outer[o + 1]!, outer[o + 2]!, outer[o + 3]!];
  const size = outer[o + 7]!;
  const px = inner[i + 4]! * size;
  const py = inner[i + 5]! * size;
  const pz = inner[i + 6]! * size;
  const cx = y * pz - z * py + w * px;
  const cy = z * px - x * pz + w * py;
  const cz = x * py - y * px + w * pz;
  put(
    out,
    at,
    turnedBy(x, y, z, w, [inner[i]!, inner[i + 1]!, inner[i + 2]!, inner[i + 3]!]),
    outer[o + 4]! + px + 2 * (y * cz - z * cy),
    outer[o + 5]! + py + 2 * (z * cx - x * cz),
    outer[o + 6]! + pz + 2 * (x * cy - y * cx),
    size * inner[i + 7]!
  );
}

export type GunRig = ReturnType<typeof createGunRig>;

export function createGunRig({ aim: { height, pitch, arms }, rig }: Weapon) {
  const { bones, parts, muzzles } = rig;
  const world = new Float64Array(bones.length * PLACE);
  const local = new Float64Array(PLACE);
  const placed = new Float64Array(PLACE);
  const binds = parts.map(([, x, y, z, w, px, py, pz, size = 1]) => [
    x!,
    y!,
    z!,
    w!,
    px!,
    py!,
    pz!,
    size,
  ]);
  const turns = new Float32Array((MAX_TURRET_BONES + 1) * 4);
  for (let i = 3; i < turns.length; i += 4) turns[i] = 1;
  const shifts = new Float32Array((MAX_TURRET_BONES + 1) * 3);
  const [factor = 1, offset = 0, least = 0, most = 90] = pitch;
  const raised = (angle: number, influence: number, turn: readonly number[]) => {
    const half = (-angle * influence) / 2;
    return turnedBy(Math.sin(half), 0, 0, Math.cos(half), turn);
  };
  const aimed = (
    role: number,
    turn: readonly number[],
    aim: ArrayLike<number>,
    influence: number
  ) => {
    if (role === AIM_ROLES.yaw || role === AIM_ROLES.counter) {
      const yaw = Math.atan2(aim[0]!, aim[2]!) * influence;
      const half = (role === AIM_ROLES.yaw ? yaw : -yaw) / 2;
      return turnedBy(0, Math.sin(half), 0, Math.cos(half), turn);
    }
    const elevation = elevationOf(aim);
    if (role === AIM_ROLES.pitch)
      return raised(
        factor * clamp(elevation, least * DEGREE, most * DEGREE) + offset * DEGREE,
        influence,
        turn
      );
    if (role > AIM_ROLES.arm) {
      const [scale, moved] = arms[role - AIM_ROLES.arm - 1] ?? PLAIN_ARM;
      return raised(
        scale! * clamp(elevation, 0, most * DEGREE) + moved! * DEGREE,
        influence,
        turn
      );
    }
    return turn;
  };
  return {
    turns,
    shifts,
    pose(aim: ArrayLike<number>, influence: number, clip: GunClip, seconds: number) {
      const step = (clamp(seconds, 0, clip.duration) / clip.duration) * clip.steps;
      const lift =
        clamp(Math.sin(elevationOf(aim)), 0, 1) * height * influence;
      bones.forEach(([parent, role, size], i) => {
        const [turnKeys, shiftKeys] = clip.tracks[i]!;
        const [a, b, along] = keyAt(turnKeys, step);
        const sign = a[1]! * b[1]! + a[2]! * b[2]! + a[3]! * b[3]! + a[4]! * b[4]! < 0 ? -1 : 1;
        const turn = [1, 2, 3, 4].map((k) => a[k]! + (sign * b[k]! - a[k]!) * along);
        const [from, to, share] = keyAt(shiftKeys, step);
        const at = (k: number) => from[k]! + (to[k]! - from[k]!) * share;
        put(
          local,
          0,
          role! > 0 && influence > 0 ? aimed(role!, turn, aim, influence) : turn,
          at(1),
          at(2) + (role === AIM_ROLES.height ? lift : 0),
          at(3),
          size!
        );
        if (parent! < 0) world.set(local, i * PLACE);
        else within(world, i * PLACE, world, parent! * PLACE, local, 0);
      });
      parts.forEach(([bone], i) => {
        within(placed, 0, world, bone! * PLACE, binds[i]!, 0);
        for (let k = 0; k < 4; k++) turns[(i + 1) * 4 + k] = placed[k]!;
        for (let k = 0; k < 3; k++) shifts[(i + 1) * 3 + k] = placed[4 + k]!;
      });
    },
    muzzle(index: number): [number, number, number] {
      const at = muzzles[index % muzzles.length]! * PLACE;
      return [world[at + 4]!, world[at + 5]!, world[at + 6]!];
    },
    facing(index: number): [number, number, number] {
      const at = muzzles[index % muzzles.length]! * PLACE;
      const [x, y, z, w] = [world[at]!, world[at + 1]!, world[at + 2]!, world[at + 3]!];
      return [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
    },
  };
}

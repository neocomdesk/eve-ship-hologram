import { fillRuns } from './areaDraws.ts';
import { beamSeconds, readBeam, type Beam } from './beam.ts';
import { MISSILE_MAPS, readMissile, type Missile } from './missile.ts';
import { MAX_TURRET_BONES } from './pose.ts';
import { readSparks, sparksEnd, type Spark } from './sparks.ts';
import { isWeaponKind, WEAPON_CONSTANTS, weaponMaps, type WeaponKind } from './weaponKinds.ts';

export type Keys = number[][];

export interface GunClip {
  duration: number;
  steps: number;
  tracks: [turns: Keys, shifts: Keys][];
}

export interface LookCurve {
  at?: number;
  to: number | 'brightness' | 'color';
  column?: number;
  scale: number;
  keys?: Keys[];
  value?: number[];
}

export interface StretchLight {
  at: number[];
  radius: number;
  color: number[];
  brightness: number;
  inner?: number;
  noise: number[];
}

export interface Stretch {
  delay: number;
  quads: number;
  constants: number[][];
  light?: StretchLight;
  curves: LookCurve[];
}

export interface WeaponLook {
  kind: WeaponKind | 'beam' | 'missile';
  loops: boolean;
  duration?: number;
  maps: (string | number[])[];
  stretches: Stretch[];
  beam?: Beam;
  missile?: Missile;
  sparks?: Spark[];
}

export interface GunRigData {
  bones: number[][];
  parts: number[][];
  vertices: number[];
  muzzles: number[];
  active: GunClip;
  fires: GunClip[];
}

export interface GunAim {
  height: number;
  pitch: number[];
  arms: number[][];
}

export interface Weapon {
  aim: GunAim;
  tracking: number;
  random: boolean;
  cycle: [positions: number, step: number];
  look: WeaponLook;
  rig: GunRigData;
}

const numbers = (value: unknown, least = 0): value is number[] =>
  Array.isArray(value) && value.length >= least && value.every(Number.isFinite);
const rows = (value: unknown, least: number): value is number[][] =>
  Array.isArray(value) && value.length > 0 && value.every((row) => numbers(row, least));

const isClip = (clip: GunClip | undefined, bones: number) =>
  !!clip &&
  Number.isFinite(clip.duration) &&
  clip.duration > 0 &&
  clip.steps > 0 &&
  Array.isArray(clip.tracks) &&
  clip.tracks.length === bones &&
  clip.tracks.every((track) => Array.isArray(track) && rows(track[0], 5) && rows(track[1], 4));

function isRig(rig: GunRigData | undefined): boolean {
  if (!rig || !rows(rig.bones, 3) || !rows(rig.parts, 7) || !numbers(rig.muzzles, 1))
    return false;
  const { length } = rig.bones;
  return (
    rig.parts.length <= MAX_TURRET_BONES &&
    rig.bones.every(([parent], i) => parent! >= -1 && parent! < i) &&
    [...rig.parts.map(([bone]) => bone!), ...rig.muzzles].every(
      (bone) => bone >= 0 && bone < length
    ) &&
    isClip(rig.active, length) &&
    Array.isArray(rig.fires) &&
    rig.fires.length > 0 &&
    rig.fires.every((clip) => isClip(clip, length))
  );
}

const EMPTY = { quads: 0, constants: [], curves: [] };

function beamLook(stored: unknown): WeaponLook | null {
  const beam = readBeam(stored);
  if (!beam) return null;
  const stretches = Array.from({ length: beam.count }, () => ({ delay: 0, ...EMPTY }));
  return { kind: 'beam', loops: true, maps: [], stretches, beam };
}

function missileLook({ missile: stored, maps, stretches }: WeaponLook): WeaponLook | null {
  const missile = readMissile(stored);
  const whole =
    Array.isArray(maps) &&
    maps.length === MISSILE_MAPS.length &&
    maps.every((map) => typeof map === 'string') &&
    Array.isArray(stretches) &&
    stretches.length > 0 &&
    stretches.every((stretch) => Number.isFinite(stretch?.delay));
  if (!missile || !whole) return null;
  const muzzles = stretches.map(({ delay }) => ({ delay, ...EMPTY }));
  return { kind: 'missile', loops: false, maps, stretches: muzzles, missile };
}

const EVERY = -1;
const COLUMNS = 4;
const KEY = 5;

const isWhole = (value: unknown, least: number, below: number) =>
  Number.isInteger(value) && (value as number) >= least && (value as number) < below;

const isChannel = (keys: unknown) => Array.isArray(keys) && keys.every((key) => numbers(key, KEY));

const isCurve = (curve: LookCurve | null, constants: number) =>
  !!curve &&
  (curve.to === 'brightness' || curve.to === 'color' || isWhole(curve.to, 0, constants)) &&
  (curve.column === undefined || isWhole(curve.column, EVERY, COLUMNS)) &&
  Number.isFinite(curve.scale) &&
  (curve.value === undefined
    ? Array.isArray(curve.keys) && curve.keys.length > 0 && curve.keys.every(isChannel)
    : numbers(curve.value, 1));

const isLight = (light: StretchLight | undefined) =>
  light === undefined ||
  (numbers(light?.color, 3) &&
    numbers(light.noise) &&
    Number.isFinite(light.radius) &&
    Number.isFinite(light.brightness));

const isStretch = (stretch: Stretch | null, constants: number) =>
  !!stretch &&
  Number.isFinite(stretch.delay) &&
  Number.isFinite(stretch.quads) &&
  rows(stretch.constants, COLUMNS) &&
  stretch.constants.length === constants &&
  isLight(stretch.light) &&
  Array.isArray(stretch.curves) &&
  stretch.curves.every((curve) => isCurve(curve, constants));

function isLook(look: WeaponLook | undefined): boolean {
  if (!look || !isWeaponKind(look.kind)) return false;
  const constants = WEAPON_CONSTANTS[look.kind].length;
  return (
    Array.isArray(look.maps) &&
    look.maps.length === weaponMaps(look.kind).length &&
    look.maps.every((map) => typeof map === 'string' || numbers(map, 2)) &&
    Array.isArray(look.stretches) &&
    look.stretches.length > 0 &&
    look.stretches.every((stretch) => isStretch(stretch, constants)) &&
    (look.duration === undefined || Number.isFinite(look.duration))
  );
}

function lookOf(look: WeaponLook | undefined): WeaponLook | null {
  if (look?.kind === 'beam') return beamLook(look);
  if (look?.kind === 'missile') return missileLook(look);
  return look && isLook(look) ? look : null;
}

function sparkling(look: WeaponLook | null, stored: unknown): WeaponLook | null {
  if (!look || stored === undefined) return look;
  return { ...look, sparks: readSparks(stored, look.stretches.length) };
}

export function readWeapon(value: unknown): Weapon | null {
  const weapon = value as Weapon | null;
  if (typeof weapon !== 'object' || weapon === null) return null;
  const { aim, cycle, tracking } = weapon;
  const look = sparkling(lookOf(weapon.look), weapon.look?.sparks);
  return look &&
    isRig(weapon.rig) &&
    numbers(aim?.pitch, 4) &&
    Array.isArray(aim.arms) &&
    aim.arms.every((arm) => numbers(arm, 2)) &&
    Number.isFinite(aim.height) &&
    Number.isFinite(tracking) &&
    numbers(cycle, 2) &&
    isWhole(cycle[1], 1, Infinity)
    ? look === weapon.look
      ? weapon
      : { ...weapon, look }
    : null;
}

export function gunVertices({ vertices }: GunRigData, count: number): Uint8Array<ArrayBuffer> | null {
  const parts = new Uint8Array(count);
  return fillRuns(vertices, parts, 0, count) ? parts : null;
}

export function keyedValue(keys: Keys, time: number): number {
  const first = keys[0];
  if (!first) return 0;
  const last = keys[keys.length - 1]!;
  if (time <= first[0]!) return first[1]!;
  if (time >= last[0]!) return last[1]!;
  let next = 1;
  while (keys[next]![0]! <= time) next += 1;
  const [from, to] = [keys[next - 1]!, keys[next]!];
  const length = to[0]! - from[0]!;
  const along = (time - from[0]!) / length;
  const [start, end] = [from[1]!, to[1]!];
  if (from[4] === 0) return start;
  if (from[4] === 1) return start + (end - start) * along;
  const square = along * along;
  const cube = square * along;
  return (
    (2 * cube - 3 * square + 1) * start +
    (cube - 2 * square + along) * from[3]! * length +
    (3 * square - 2 * cube) * end +
    (cube - square) * to[2]! * length
  );
}

export interface PlayedStretch {
  time: number;
  constants: Float32Array;
  light: { brightness: number; color: number[] } | null;
}

export function playedLook({
  stretches,
}: {
  stretches: Pick<Stretch, 'constants' | 'light' | 'curves' | 'delay'>[];
}) {
  const played = stretches.map(
    ({ constants, light }): PlayedStretch => ({
      time: 0,
      constants: new Float32Array(constants.flat()),
      light: light ? { brightness: light.brightness, color: [...light.color] } : null,
    })
  );
  return function at(since: number): PlayedStretch[] {
    stretches.forEach(({ delay, curves }, i) => {
      const time = since - delay;
      played[i]!.time = time;
      for (const { at: other = i, to, column, scale, keys, value } of curves) {
        const target = played[other];
        if (!target) continue;
        const values = value ?? keys!.map((channel) => keyedValue(channel, time));
        if (to === 'brightness') {
          if (target.light) target.light.brightness = values[0]! * scale;
        } else if (to === 'color') {
          if (target.light) target.light.color = values.slice(0, 3).map((part) => part * scale);
        } else if (column === undefined) {
          values.forEach((part, k) => (target.constants[to * 4 + k] = part * scale));
        } else if (column === EVERY) {
          target.constants.fill(values[0]! * scale, to * 4, to * 4 + 4);
        } else target.constants[to * 4 + column] = values[0]! * scale;
      }
    });
    return played;
  };
}

const lastKey = (keys: Keys[] | undefined) =>
  Math.max(0, ...(keys ?? []).map((channel) => channel[channel.length - 1]?.[0] ?? 0));

export const loopEnds = ({ beam }: WeaponLook) =>
  beam ? beamSeconds(beam) : { opens: 0, closes: 0 };

const TAKE_OFF = 0.1;

export function lookSeconds({ kind, stretches, duration, sparks = [] }: WeaponLook): number {
  if (kind === 'beam') return 0;
  if (kind === 'missile')
    return Math.max(...stretches.map(({ delay }, i) => delay + Math.max(TAKE_OFF, sparksEnd(sparks, i))));
  if (duration !== undefined) return duration;
  const names = WEAPON_CONSTANTS[kind];
  const longest = stretches.map(({ constants, curves, delay }) => {
    const shots = constants[names.indexOf('Shots')];
    const flashes = constants[names.indexOf('Flashes')];
    const tail = shots && kind !== 'projectile' && shots[3]! > 0 ? 1 / shots[3]! : 0;
    return Math.max(
      delay + (shots && kind !== 'projectile' ? shots[1]! + tail : 0),
      flashes ? delay + shots![0]! + flashes[1]! : 0,
      ...curves.map(({ keys }) => delay + lastKey(keys))
    );
  });
  return Math.max(...longest);
}

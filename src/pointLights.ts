import type { Posed } from './pose.ts';

export const MAX_POINT_LIGHTS = 64;
export const MAX_LIGHT_PROFILES = 4;
export const PROFILE_SAMPLES = 32;
export const LIGHT_FLOATS = 7;
const SPOT_FLOATS = 12;
const RIDER_FLOATS = 13;
const PLANE_FLOATS = 8;
const AIM_FLOATS = 4;
const OMNI = [0, 0, 0, -1];
const ROUND = [0, 0, 0, 0];
const MOST_GLOW = 0.8;
export const ENGINE_LAMP = -1;

export const glowShare = (inner = 0) => 1 - Math.min(Math.max(inner, 0), MOST_GLOW);

export interface LightInners {
  points?: unknown;
  spots?: unknown;
  planes?: unknown;
  riders?: unknown;
  extra?: unknown;
}

export interface PackedPointLights {
  count: number;
  block: Float32Array;
  spots: Float32Array;
  hues: Float32Array;
  aims: Float32Array;
  profiles: Float32Array;
  spreads: Float32Array;
  riders: RiderLamp[];
}

export interface RiderLamp {
  slot: number;
  part: number;
  spot: number[];
  aim: number[];
}

export interface PointGlow {
  spot: number[];
  hue: number[];
  inner: number;
}

interface Lit {
  spot: number[];
  hue: number[];
  aim: number[];
  spread: number[];
  inner: number;
  part?: number;
}

const finite = (value: unknown): value is number => typeof value === 'number' && isFinite(value);

function readProfiles(cones: unknown): number[][] | null {
  const profiles = (cones as { profiles?: unknown } | null)?.profiles;
  if (!Array.isArray(profiles) || profiles.length > MAX_LIGHT_PROFILES) return null;
  const read = profiles.filter(
    (curve): curve is number[] =>
      Array.isArray(curve) &&
      curve.length === PROFILE_SAMPLES &&
      curve.every((value) => finite(value) && value >= 0)
  );
  return read.length === profiles.length ? read : null;
}

function aimAt(cones: unknown, index: number, profiles: number): number[] {
  const aims = (cones as { aims?: unknown } | null)?.aims;
  if (!Array.isArray(aims)) return OMNI;
  const aim: unknown[] = aims.slice(index * AIM_FLOATS, (index + 1) * AIM_FLOATS);
  if (aim.length !== AIM_FLOATS || !aim.every(finite)) return OMNI;
  const [x, y, z, profile] = aim;
  const length = Math.hypot(x, y, z);
  if (!Number.isInteger(profile) || profile < 0 || profile >= profiles || length < 0.5) return OMNI;
  return [x / length, y / length, z / length, profile];
}

function innerAt(inners: unknown, index: number, count: number): number {
  if (!Array.isArray(inners) || inners.length !== count) return 0;
  const inner: unknown = inners[index];
  return finite(inner) && (inner > 0 || inner === ENGINE_LAMP) ? inner : 0;
}

const shedsLight = (radius: number, hue: number[]) =>
  radius > 0 && hue.every((value) => value >= 0) && hue.some((value) => value > 0);

function pointLit(entry: unknown, cones: unknown, profiles: number, inners?: unknown): Lit[] {
  if (!Array.isArray(entry) || entry.length % LIGHT_FLOATS !== 0) return [];
  const lit: Lit[] = [];
  for (let at = 0; at < entry.length; at += LIGHT_FLOATS) {
    const light: unknown[] = entry.slice(at, at + LIGHT_FLOATS);
    if (!light.every(finite)) continue;
    const [, , , radius = 0, ...hue] = light;
    if (!shedsLight(radius, hue)) continue;
    const aim = aimAt(cones, at / LIGHT_FLOATS, profiles);
    const inner = innerAt(inners, at / LIGHT_FLOATS, entry.length / LIGHT_FLOATS);
    lit.push({ spot: light.slice(0, 4), hue, aim, spread: ROUND, inner });
  }
  return lit;
}

function spotLit(entry: unknown, inners: unknown, floats = SPOT_FLOATS): Lit[] {
  if (!Array.isArray(entry) || entry.length % floats !== 0) return [];
  const lit: Lit[] = [];
  for (let at = 0; at < entry.length; at += floats) {
    const light: unknown[] = entry.slice(at, at + floats);
    if (!light.every(finite)) continue;
    const [x, y, z, radius = 0, r = 0, g = 0, b = 0, ax = 0, ay = 0, az = 0, outer = 0, inner = 0] =
      light;
    const part = light[SPOT_FLOATS];
    const length = Math.hypot(ax, ay, az);
    if (!shedsLight(radius, [r, g, b]) || length < 0.5) continue;
    if (part !== undefined && !(Number.isInteger(part) && part > 0)) continue;
    lit.push({
      spot: [x, y, z, radius],
      hue: [r, g, b],
      aim: [ax / length, ay / length, az / length, -1],
      spread: [outer, inner, 0, 0],
      inner: innerAt(inners, at / floats, entry.length / floats),
      ...(part === undefined ? {} : { part }),
    });
  }
  return lit;
}

function planeLit(entry: unknown, inners: unknown): Lit[] {
  if (!Array.isArray(entry) || entry.length % PLANE_FLOATS !== 0) return [];
  const lit: Lit[] = [];
  for (let at = 0; at < entry.length; at += PLANE_FLOATS) {
    const light: unknown[] = entry.slice(at, at + PLANE_FLOATS);
    if (!light.every(finite)) continue;
    const [x = 0, y = 0, z = 0, radius = 0, r = 0, g = 0, b = 0, part = 0] = light;
    if (!shedsLight(radius, [r, g, b]) || !Number.isInteger(part) || part < 0) continue;
    lit.push({
      spot: [x, y, z, radius],
      hue: [r, g, b],
      aim: OMNI,
      spread: ROUND,
      inner: innerAt(inners, at / PLANE_FLOATS, entry.length / PLANE_FLOATS),
      ...(part > 0 ? { part } : {}),
    });
  }
  return lit;
}

const brightest = (lit: Lit) => Math.max(...lit.hue) * glowShare(lit.inner);

function packedLights(shown: readonly Lit[], curves: readonly number[][]): PackedPointLights {
  const lights = MAX_POINT_LIGHTS * 4;
  const block = new Float32Array(lights * 4 + MAX_LIGHT_PROFILES * PROFILE_SAMPLES);
  const spots = block.subarray(0, lights);
  const hues = block.subarray(lights, lights * 2);
  const aims = block.subarray(lights * 2, lights * 3);
  const profiles = block.subarray(lights * 3, block.length - lights);
  const spreads = block.subarray(block.length - lights);
  curves.forEach((curve, i) => profiles.set(curve, i * PROFILE_SAMPLES));
  const riders: RiderLamp[] = [];
  shown.forEach(({ spot, hue, aim, spread, inner, part }, i) => {
    spots.set(spot, i * 4);
    hues.set(hue, i * 4);
    aims.set(aim, i * 4);
    spreads.set([spread[0]!, spread[1]!, part ? 1 : 0, inner], i * 4);
    if (part) riders.push({ slot: i, part, spot: spot.slice(0, 3), aim: aim.slice(0, 3) });
  });
  return { count: shown.length, block, spots, hues, aims, profiles, spreads, riders };
}

export function packPointLights(
  entry: unknown,
  cones?: unknown,
  spotEntry?: unknown,
  riderEntry?: unknown,
  planeEntry?: unknown,
  extraEntry?: unknown,
  inners: LightInners = {}
): PackedPointLights {
  const curves = readProfiles(cones) ?? [];
  const spotted = [
    ...spotLit(spotEntry, inners.spots),
    ...spotLit(riderEntry, inners.riders, RIDER_FLOATS),
  ];
  const lit = [...pointLit(entry, cones, curves.length, inners.points), ...spotted];
  const own = (
    spotted.length > 0 ? lit.toSorted((a, b) => brightest(b) - brightest(a)) : lit
  ).slice(0, MAX_POINT_LIGHTS);
  const added = [
    ...planeLit(planeEntry, inners.planes),
    ...pointLit(extraEntry, null, 0, inners.extra),
  ];
  const shown = [...own, ...added.slice(0, MAX_POINT_LIGHTS - own.length)];
  return packedLights(shown, curves);
}

export function addGlows({ count, spots, hues, aims, spreads }: PackedPointLights, glows: PointGlow[]) {
  const added = glows.slice(0, MAX_POINT_LIGHTS - count);
  added.forEach(({ spot, hue, inner }, i) => {
    const at = (count + i) * 4;
    spots.set(spot, at);
    hues.set(hue, at);
    aims.set(OMNI, at);
    spreads.set([0, 0, 0, inner], at);
  });
  return count + added.length;
}

interface Shed extends Lit {
  weight: number;
}

const AIM_PROFILE = 3;

function unpacked(lights: PackedPointLights, weight: number): Shed[] {
  const four = (from: Float32Array, i: number) => [...from.subarray(i * 4, i * 4 + 4)];
  const parts = new Map(lights.riders.map((rider) => [rider.slot, rider]));
  return Array.from({ length: lights.count }, (_, i) => {
    const rider = parts.get(i);
    const [x, y, z, radius] = four(lights.spots, i);
    const [ax, ay, az, profile] = four(lights.aims, i);
    return {
      spot: rider ? [...rider.spot, radius!] : [x!, y!, z!, radius!],
      aim: rider ? [...rider.aim, profile!] : [ax!, ay!, az!, profile!],
      hue: four(lights.hues, i).slice(0, 3),
      spread: four(lights.spreads, i),
      inner: lights.spreads[i * 4 + 3]!,
      weight,
      ...(rider ? { part: rider.part } : {}),
    };
  });
}

const curveAt = ({ profiles }: PackedPointLights, index: number) =>
  [...profiles.subarray(index * PROFILE_SAMPLES, (index + 1) * PROFILE_SAMPLES)];

export function blendPointLights(
  from: PackedPointLights,
  to: PackedPointLights,
  along: number
): PackedPointLights {
  const curves: string[] = [];
  const profiled = (lights: PackedPointLights, weight: number) =>
    unpacked(lights, weight).map((light) => {
      const index = light.aim[AIM_PROFILE]!;
      if (index < 0) return light;
      const curve = JSON.stringify(curveAt(lights, index));
      if (!curves.includes(curve)) curves.push(curve);
      const at = curves.indexOf(curve);
      light.aim[AIM_PROFILE] = at < MAX_LIGHT_PROFILES ? at : -1;
      return light;
    });
  const lit = new Map<string, Shed>();
  const place = ({ spot, aim, spread, part }: Shed) => JSON.stringify([spot, aim, spread, part]);
  for (const light of profiled(from, 1 - along))
    lit.set(place(light), { ...light, hue: light.hue.map((value) => value * (1 - along)) });
  for (const light of profiled(to, along)) {
    const held = lit.get(place(light));
    const hue = light.hue.map((value, i) => value * along + (held?.hue[i] ?? 0));
    lit.set(place(light), { ...light, hue });
  }
  const shown = [...lit.values()]
    .toSorted((a, b) => brightest(b) - brightest(a))
    .slice(0, MAX_POINT_LIGHTS);
  return packedLights(
    shown,
    curves.slice(0, MAX_LIGHT_PROFILES).map((curve) => JSON.parse(curve) as number[])
  );
}

function turned(turns: Float32Array, part: number, [px, py, pz]: number[]): number[] {
  const x = turns[part * 4]!;
  const y = turns[part * 4 + 1]!;
  const z = turns[part * 4 + 2]!;
  const w = turns[part * 4 + 3]!;
  const cx = y * pz! - z * py! + w * px!;
  const cy = z * px! - x * pz! + w * py!;
  const cz = x * py! - y * px! + w * pz!;
  return [
    px! + 2 * (y * cz - z * cy),
    py! + 2 * (z * cx - x * cz),
    pz! + 2 * (x * cy - y * cx),
  ];
}

export function placeRiderLamps(
  { spots, aims, riders }: PackedPointLights,
  { turns, shifts }: Pick<Posed, 'turns' | 'shifts'>,
  centre: ArrayLike<number>,
  size: number
): void {
  for (const { slot, part, spot, aim } of riders) {
    if (part * 4 + 3 >= turns.length) continue;
    const placed = turned(
      turns,
      part,
      spot.map((value, axis) => value * size + centre[axis]!)
    );
    for (let axis = 0; axis < 3; axis++)
      spots[slot * 4 + axis] = (placed[axis]! + shifts[part * 3 + axis]! - centre[axis]!) / size;
    aims.set(turned(turns, part, aim), slot * 4);
  }
}

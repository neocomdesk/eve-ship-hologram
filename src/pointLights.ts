export const MAX_POINT_LIGHTS = 32;
export const MAX_LIGHT_PROFILES = 4;
export const PROFILE_SAMPLES = 32;
export const POINT_KNEE = 0.55;
export const POINT_PEAK = 0.8;
const LIGHT_FLOATS = 7;
const AIM_FLOATS = 4;
const OMNI = [0, 0, 0, -1];

export interface PackedPointLights {
  count: number;
  block: Float32Array;
  spots: Float32Array;
  hues: Float32Array;
  aims: Float32Array;
  profiles: Float32Array;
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

export function packPointLights(entry: unknown, cones?: unknown): PackedPointLights {
  const block = new Float32Array(MAX_POINT_LIGHTS * 12 + MAX_LIGHT_PROFILES * PROFILE_SAMPLES);
  const spots = block.subarray(0, MAX_POINT_LIGHTS * 4);
  const hues = block.subarray(MAX_POINT_LIGHTS * 4, MAX_POINT_LIGHTS * 8);
  const aims = block.subarray(MAX_POINT_LIGHTS * 8, MAX_POINT_LIGHTS * 12);
  const profiles = block.subarray(MAX_POINT_LIGHTS * 12);
  const packed = { count: 0, block, spots, hues, aims, profiles };
  if (!Array.isArray(entry) || entry.length % LIGHT_FLOATS !== 0) return packed;
  const curves = readProfiles(cones) ?? [];
  curves.forEach((curve, i) => profiles.set(curve, i * PROFILE_SAMPLES));
  let count = 0;
  for (let at = 0; at < entry.length && count < MAX_POINT_LIGHTS; at += LIGHT_FLOATS) {
    const light: unknown[] = entry.slice(at, at + LIGHT_FLOATS);
    if (!light.every(finite)) continue;
    const [, , , radius = 0, ...hue] = light;
    if (radius <= 0 || hue.some((value) => value < 0) || hue.every((value) => value === 0))
      continue;
    spots.set(light.slice(0, 4), count * 4);
    hues.set(hue, count * 4);
    aims.set(aimAt(cones, at / LIGHT_FLOATS, curves.length), count * 4);
    count += 1;
  }
  return { ...packed, count };
}

export function cappedLight(shed: readonly number[]): number[] {
  const most = Math.max(...shed);
  if (most <= POINT_KNEE) return [...shed];
  const room = POINT_PEAK - POINT_KNEE;
  const scale = (POINT_KNEE + room * (1 - Math.exp((POINT_KNEE - most) / room))) / most;
  return shed.map((value) => value * scale);
}

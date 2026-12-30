import type { GlowSet } from './glows.ts';
import type { Cone, Light, PlaneSet, Skin } from './skin.ts';

interface Painted<Set> {
  sets: Set[];
  tints: number[][];
}

export interface LookLights {
  lamps?: { rows: Light[]; tones?: number[][]; sizes?: number[]; parts?: number[] };
  cones?: Cone[];
  planes?: Painted<PlaneSet<string>>;
  glows?: Painted<GlowSet<string>>;
  haze?: Haze;
}

interface Haze {
  items: number[][];
  tints: number[][];
}

const isHaze = (haze: Partial<Haze> | undefined) =>
  haze === undefined || (Array.isArray(haze.items) && Array.isArray(haze.tints));

const isPainted = (kind: Partial<Painted<{ maps: unknown }>> | undefined) =>
  kind === undefined ||
  (Array.isArray(kind.tints) &&
    Array.isArray(kind.sets) &&
    kind.sets.every((set) => Array.isArray(set?.maps)));

function isLookLights(file: unknown): file is LookLights {
  if (typeof file !== 'object' || file === null) return false;
  const { lamps, cones, planes, glows, haze } = file as LookLights;
  return (
    (lamps === undefined || Array.isArray(lamps?.rows)) &&
    (cones === undefined || Array.isArray(cones)) &&
    isPainted(planes) &&
    isPainted(glows) &&
    isHaze(haze)
  );
}

export const readLookLights = (file: unknown): LookLights => (isLookLights(file) ? file : {});

interface Riding {
  lights?: number[];
  cones?: number[];
}

function withLookParts<Entry extends Riding>(
  entry: Entry | null,
  { lamps, cones }: LookLights
): Entry | null {
  if (!entry || (!lamps && !cones)) return entry;
  const worn = { ...entry };
  if (lamps) {
    delete worn.lights;
    if (lamps.parts) worn.lights = lamps.parts;
  }
  if (cones) delete worn.cones;
  return worn;
}

export interface HullLights {
  lights: Light[];
  lightTones: number[][] | null;
  lightSizes: number[] | null;
  cones: Cone[];
  spins: Skin['spins'];
  moves: Skin['moves'];
  planes: Painted<PlaneSet<string>>;
  glows: Painted<GlowSet<string>>;
  haze: Haze;
}

export function wornLights(own: HullLights, look: LookLights): HullLights {
  const { lamps, cones, planes, glows, haze } = look;
  return {
    lights: lamps?.rows ?? own.lights,
    lightTones: lamps ? (lamps.tones ?? null) : own.lightTones,
    lightSizes: lamps ? (lamps.sizes ?? null) : own.lightSizes,
    cones: cones ?? own.cones,
    spins: withLookParts(own.spins, look),
    moves: withLookParts(own.moves, look),
    planes: planes ?? own.planes,
    glows: glows ?? own.glows,
    haze: haze ?? own.haze,
  };
}

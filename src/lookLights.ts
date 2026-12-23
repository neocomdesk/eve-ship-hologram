import type { GlowSet } from './glows.ts';
import type { Cone, Light, PlaneSet } from './skin.ts';

interface Painted<Set> {
  sets: Set[];
  tints: number[][];
}

export interface LookLights {
  lamps?: { rows: Light[]; tones?: number[][]; parts?: number[] };
  cones?: Cone[];
  planes?: Painted<PlaneSet<string>>;
  glows?: Painted<GlowSet<string>>;
}

const isPainted = (kind: Partial<Painted<unknown>> | undefined) =>
  kind === undefined || (Array.isArray(kind.sets) && Array.isArray(kind.tints));

export function readLookLights(file: unknown): LookLights {
  const { lamps, cones, planes, glows } = (file ?? {}) as LookLights;
  const known =
    (lamps === undefined || Array.isArray(lamps.rows)) &&
    (cones === undefined || Array.isArray(cones)) &&
    isPainted(planes) &&
    isPainted(glows);
  return known ? ((file as LookLights | null) ?? {}) : {};
}

interface Riding {
  lights?: number[];
  cones?: number[];
}

export function withLookParts<Entry extends Riding>(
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

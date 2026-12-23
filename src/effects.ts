import { sum } from './math.ts';
import { scrolled } from './planes.ts';

export const EFFECT_VERTEX_FLOATS = 8;
export const FLARE_FLOATS = 20;
const FRAME_FLOATS = 9;
const MAPS = 3;
const MASK = 2;

export interface EffectLayer<Texture> {
  mesh: number;
  first: number;
  count: number;
  facing: number;
  solid?: number;
  twoSided: number;
  clamp: number;
  maps: Texture[];
  frame: number[];
  color: number[];
  fresnel: number[];
  transforms: number[];
  scrolls: number[];
  part?: number;
}

export interface EffectDraws<Texture> {
  meshes: { vertices: number[]; indices: number[] }[];
  layers: EffectLayer<Texture>[];
  flares: number[][];
  warp?: number;
}

export const warpWeight = (kind: number, warp: number) =>
  kind === 1 ? 1 - warp : kind === 2 ? warp : 1;

export interface EffectSet<Texture> extends EffectDraws<Texture> {
  group: string;
}

const numbers = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((part) => typeof part === 'number');
const listOf = <Item>(value: unknown, fits: (item: unknown) => item is Item): value is Item[] =>
  Array.isArray(value) && value.every(fits);
const LAYER_LISTS = ['frame', 'color', 'fresnel', 'transforms', 'scrolls'] as const;
const LAYER_NUMBERS = ['mesh', 'first', 'count', 'facing', 'twoSided', 'clamp'] as const;

function isMesh(value: unknown): value is EffectDraws<string>['meshes'][number] {
  const mesh = value as { vertices?: unknown; indices?: unknown } | null;
  return (
    typeof mesh === 'object' && mesh !== null && numbers(mesh.vertices) && numbers(mesh.indices)
  );
}

function isLayer(value: unknown): value is EffectLayer<string> {
  if (typeof value !== 'object' || value === null) return false;
  const layer = value as Record<string, unknown>;
  return (
    LAYER_NUMBERS.every((name) => typeof layer[name] === 'number') &&
    LAYER_LISTS.every((name) => numbers(layer[name])) &&
    listOf(layer.maps, (map): map is string => typeof map === 'string') &&
    (layer.part === undefined || typeof layer.part === 'number')
  );
}

export function readEffectDraws(entry: unknown): EffectDraws<string> | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const { meshes, layers, flares } = entry as Record<string, unknown>;
  if (!listOf(meshes, isMesh) || !listOf(layers, isLayer) || !listOf(flares, numbers)) return null;
  return { meshes, layers, flares };
}

export interface PackedLayer<Texture> {
  first: number;
  count: number;
  facing: number;
  solid: boolean;
  twoSided: boolean;
  mirrored: boolean;
  clamp: boolean;
  single: number;
  part: number;
  warp: number;
  maps: [Texture, Texture, Texture];
  frame: Float32Array;
  origin: Float32Array;
  color: Float32Array;
  fresnel: Float32Array;
  transforms: Float32Array;
  rates: Float32Array;
  rests: Float32Array;
  offsets: Float32Array;
}

function volume([a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0]: number[]): number {
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

const TO_EYE = 2;

export function packEffects<Texture>(given: readonly EffectDraws<Texture>[]): {
  vertices: Float32Array;
  indices: Uint32Array;
  layers: PackedLayer<Texture>[];
  flares: Float32Array;
  flareCount: number;
  flareRuns: number[];
} {
  const sets = [0, 1, 2].flatMap((kind) => given.filter((set) => (set.warp ?? 0) === kind));
  const meshes = sets.flatMap((set) => set.meshes);
  const vertices = new Float32Array(sum(meshes.map((mesh) => mesh.vertices.length)));
  const indices = new Uint32Array(sum(meshes.map((mesh) => mesh.indices.length)));
  const layers: PackedLayer<Texture>[] = [];
  let vertexAt = 0;
  let indexAt = 0;
  for (const set of sets) {
    const firsts = set.meshes.map((mesh) => {
      const first = indexAt;
      const base = vertexAt / EFFECT_VERTEX_FLOATS;
      vertices.set(mesh.vertices, vertexAt);
      mesh.indices.forEach((index, i) => {
        indices[indexAt + i] = index + base;
      });
      vertexAt += mesh.vertices.length;
      indexAt += mesh.indices.length;
      return first;
    });
    for (const layer of set.layers) {
      const start = firsts[layer.mesh];
      const [first, last = first, mask] =
        layer.maps.length === 2 ? [layer.maps[0], undefined, layer.maps[1]] : layer.maps;
      if (start === undefined || first === undefined || mask === undefined) continue;
      layers.push({
        first: start + layer.first,
        count: layer.count,
        facing: layer.facing,
        solid: layer.solid === 1,
        twoSided: layer.twoSided === 1,
        mirrored: layer.facing !== TO_EYE && volume(layer.frame) < 0,
        clamp: layer.clamp === 1,
        single: layer.maps.length === 2 ? 1 : 0,
        part: layer.part ?? 0,
        warp: set.warp ?? 0,
        maps: [first, last, mask],
        frame: Float32Array.from(layer.frame.slice(0, FRAME_FLOATS)),
        origin: Float32Array.from(layer.frame.slice(FRAME_FLOATS)),
        color: Float32Array.from(layer.color),
        fresnel: Float32Array.from(layer.fresnel),
        transforms: Float32Array.from(layer.transforms),
        rates: Float32Array.from(
          { length: MAPS * 2 },
          (_, i) => layer.scrolls[(i >> 1) * 4 + (i & 1)] ?? 0
        ),
        rests: Float32Array.from(
          { length: MAPS * 2 },
          (_, i) => layer.scrolls[(i >> 1) * 4 + 2 + (i & 1)] ?? 0
        ),
        offsets: new Float32Array(MAPS * 2),
      });
    }
  }
  const flares = sets.flatMap((set) => set.flares);
  return {
    vertices,
    indices,
    layers: [...layers.filter(({ solid }) => solid), ...layers.filter(({ solid }) => !solid)],
    flares: Float32Array.from(
      flares.flatMap((flare) => Array.from({ length: FLARE_FLOATS }, (_, i) => flare[i] ?? 0))
    ),
    flareCount: flares.length,
    flareRuns: [0, 1, 2].map((kind) =>
      sum(sets.filter((set) => (set.warp ?? 0) === kind).map((set) => set.flares.length))
    ),
  };
}

export function layerOffsets(
  {
    rates,
    rests,
    offsets,
    clamp,
  }: Pick<PackedLayer<unknown>, 'rates' | 'rests' | 'offsets' | 'clamp'>,
  time: number
): Float32Array {
  scrolled(offsets, rates, time);
  for (let i = 0; i < offsets.length; i++) {
    if (clamp && i >= MASK * 2) offsets[i] = (rates[i] ?? 0) * time;
    offsets[i] = (offsets[i] ?? 0) + (rests[i] ?? 0);
  }
  return offsets;
}

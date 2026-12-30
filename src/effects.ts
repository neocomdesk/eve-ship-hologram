import { readDistortion, type Distortion } from './distortion.ts';
import { isLines, type LineDraw } from './lines.ts';
import { isTraffic, type TrafficDraw } from './traffic.ts';
import { sum } from './math.ts';
import { isMotion, packedMotion, type EffectMotion, type PackedMotion } from './motion.ts';
import { scrolled } from './planes.ts';

export const EFFECT_VERTEX_FLOATS = 8;
export const FLARE_FLOATS = 20;
const FRAME_FLOATS = 9;
const PULSE_FLOATS = 7;
const MAPS = 3;
const MASK = 2;

export interface Pulse {
  length: number;
  rows: number[][];
}

export interface Moves {
  frame?: number[][];
  color?: number[][];
  fresnel?: number[][];
  transforms?: number[][];
  scrolls?: number[][];
  tint?: number[][];
}

export interface EffectLayer<Texture> {
  mesh: number;
  first: number;
  count: number;
  facing: number;
  solid?: number;
  inside?: number;
  alpha?: number;
  twoSided: number;
  clamp: number;
  maps: Texture[];
  frame: number[];
  color: number[];
  fresnel: number[];
  transforms: number[];
  scrolls: number[];
  drift?: number[];
  part?: number;
  pulse?: Pulse;
  moves?: Moves;
  far?: Moves;
  long?: Moves;
  place?: number[];
  soft?: number[];
  perVertex?: number;
  lifted?: number;
  second?: EffectHalf<Texture>;
  glass?: EffectGlass<Texture>;
  motion?: EffectMotion<Texture>;
  twoColor?: number[];
  axis?: number[];
  haze?: number[];
  cube?: EffectCube<Texture>;
  volume?: EffectVolume<Texture>;
  live?: number[];
}

export interface EffectGlass<Texture> {
  maps: Texture[];
  diffuse: number[];
  fresnel: number[];
  gloss: number[];
  glow: number[];
}

export interface EffectHalf<Texture> {
  alpha: number;
  maps: Texture[];
  color: number[];
  fresnel: number[];
  transforms: number[];
  scrolls: number[];
  drift?: number[];
}

export interface EffectCube<Texture> {
  maps: Texture[];
  warp: number[];
}

export interface EffectVolume<Texture> {
  maps: Texture[];
  tint: number[];
  scrolls: number[];
  center: number[];
  size: number;
}

export interface EffectDraws<Texture> {
  meshes: { vertices: number[]; indices: number[] }[];
  layers: EffectLayer<Texture>[];
  alphaLayers?: EffectLayer<Texture>[];
  moreLayers?: EffectLayer<Texture>[];
  shadedLayers?: EffectLayer<Texture>[];
  insideLayers?: EffectLayer<Texture>[];
  cubeLayers?: EffectLayer<Texture>[];
  volumeLayers?: EffectLayer<Texture>[];
  traffic?: TrafficDraw<Texture>[];
  lines?: LineDraw<Texture>[];
  flares: number[][];
  halos?: number[][];
  turned?: number[][];
  gleams?: number[][];
  distortion?: Distortion<Texture>;
  signals?: unknown[];
  flareLive?: number[];
  spares?: EffectDraws<Texture>;
  warp?: number;
}

export const layersOf = <Texture>({
  layers,
  alphaLayers = [],
  moreLayers = [],
  shadedLayers = [],
  insideLayers = [],
  cubeLayers = [],
  volumeLayers = [],
}: EffectDraws<Texture>) => [
  ...layers,
  ...alphaLayers,
  ...moreLayers,
  ...shadedLayers,
  ...insideLayers,
  ...cubeLayers,
  ...volumeLayers,
];

export const texturesOf = <Texture>(set: EffectDraws<Texture>): Texture[] => [
  ...layersOf(set).flatMap(layerMaps),
  ...(set.traffic ?? []).map((flight) => flight.map),
  ...(set.lines ?? []).map((line) => line.map),
  ...(set.distortion?.layers.flatMap(({ maps }) => maps) ?? []),
];

export const layerMaps = <Texture>({
  maps,
  second,
  glass,
  motion,
  cube,
  volume,
}: EffectLayer<Texture>) => [
  ...maps,
  ...(cube?.maps ?? []),
  ...(volume?.maps ?? []),
  ...(motion?.maps ?? []),
  ...(second?.maps ?? []),
  ...(glass?.maps ?? []),
];

const KINDS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

export interface Flight {
  speed: number;
  colour: number;
}

const STOPPED: Flight = { speed: 0, colour: 0 };

export const warpWeight = (
  kind: number,
  warp: number,
  siege = 0,
  { speed, colour }: Flight = STOPPED
) =>
  [
    1,
    1 - warp,
    warp,
    1 - siege,
    siege,
    (1 - speed) * (1 - siege),
    speed * (1 - colour),
    speed * colour,
    siege * (1 - speed),
  ][kind] ?? 1;

export interface EffectSet<Texture> extends EffectDraws<Texture> {
  group: string;
}

export const withSpares = <Set extends EffectSet<string>>(sets: readonly Set[]): EffectSet<string>[] =>
  sets.flatMap(({ spares, ...set }) => (spares ? [set, { ...spares, group: set.group }] : [set]));

const numbers = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((part) => typeof part === 'number');
const listOf = <Item>(value: unknown, fits: (item: unknown) => item is Item): value is Item[] =>
  Array.isArray(value) && value.every(fits);
const HALF_LISTS = ['color', 'fresnel', 'transforms', 'scrolls'] as const;
const LAYER_LISTS = ['frame', ...HALF_LISTS] as const;
const LAYER_NUMBERS = ['mesh', 'first', 'count', 'facing', 'twoSided', 'clamp'] as const;

function isMesh(value: unknown): value is EffectDraws<string>['meshes'][number] {
  const mesh = value as { vertices?: unknown; indices?: unknown } | null;
  return (
    typeof mesh === 'object' && mesh !== null && numbers(mesh.vertices) && numbers(mesh.indices)
  );
}

function isPulse(value: unknown): value is Pulse {
  const { length, rows } = (value ?? {}) as Partial<Pulse>;
  return (
    typeof length === 'number' &&
    length > 0 &&
    listOf(rows, (row): row is number[] => numbers(row) && row.length === PULSE_FLOATS) &&
    rows.length > 1
  );
}

const names = (value: unknown): value is string[] =>
  listOf(value, (map): map is string => typeof map === 'string');

const GLASS_LISTS = { diffuse: 12, fresnel: 12, gloss: 4, glow: 3 } as const;

function isGlass(value: unknown): value is EffectGlass<string> {
  const glass = value as Partial<Record<keyof EffectGlass<string>, unknown>> | null;
  return (
    Object.entries(GLASS_LISTS).every(([name, length]) => {
      const list = glass?.[name as keyof typeof GLASS_LISTS];
      return numbers(list) && list.length === length;
    }) &&
    names(glass?.maps) &&
    glass.maps.length === 2
  );
}

function isHalf(value: unknown): value is EffectHalf<string> {
  const half = value as Partial<Record<keyof EffectHalf<string>, unknown>> | null;
  return (
    typeof half?.alpha === 'number' &&
    HALF_LISTS.every((name) => numbers(half[name])) &&
    names(half.maps) &&
    half.maps.length === MAPS
  );
}

function isCube(value: unknown): value is EffectCube<string> {
  const cube = value as Partial<Record<keyof EffectCube<string>, unknown>> | null;
  return numbers(cube?.warp) && cube.warp.length === 3 && names(cube.maps) && cube.maps.length === 6;
}

function isVolume(value: unknown): value is EffectVolume<string> {
  const volume = value as Partial<Record<keyof EffectVolume<string>, unknown>> | null;
  return (
    numbers(volume?.tint) &&
    volume.tint.length === 8 &&
    numbers(volume.scrolls) &&
    volume.scrolls.length === 12 &&
    numbers(volume.center) &&
    typeof volume.size === 'number' &&
    names(volume.maps) &&
    volume.maps.length === 1
  );
}

function isLayer(value: unknown): value is EffectLayer<string> {
  if (typeof value !== 'object' || value === null) return false;
  const layer = value as Record<string, unknown>;
  return (
    LAYER_NUMBERS.every((name) => typeof layer[name] === 'number') &&
    LAYER_LISTS.every((name) => numbers(layer[name])) &&
    names(layer.maps) &&
    (layer.lifted === undefined || typeof layer.lifted === 'number') &&
    (layer.perVertex === undefined || typeof layer.perVertex === 'number') &&
    (layer.second === undefined || isHalf(layer.second)) &&
    (layer.glass === undefined || isGlass(layer.glass)) &&
    (layer.motion === undefined || isMotion(layer.motion)) &&
    (layer.twoColor === undefined || (numbers(layer.twoColor) && layer.twoColor.length === 8)) &&
    (layer.haze === undefined || (numbers(layer.haze) && layer.haze.length === 12)) &&
    (layer.cube === undefined || isCube(layer.cube)) &&
    (layer.volume === undefined || isVolume(layer.volume)) &&
    (layer.axis === undefined || (numbers(layer.axis) && layer.axis.length === 3)) &&
    (layer.part === undefined || typeof layer.part === 'number') &&
    (layer.soft === undefined || numbers(layer.soft)) &&
    (layer.pulse === undefined || isPulse(layer.pulse))
  );
}

const isBlended = (value: unknown): value is EffectLayer<string> =>
  isLayer(value) && typeof value.alpha === 'number';

export function readEffectDraws(entry: unknown): EffectDraws<string> | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const {
    meshes,
    layers,
    alphaLayers = [],
    moreLayers = [],
    shadedLayers = [],
    insideLayers = [],
    cubeLayers = [],
    volumeLayers = [],
    traffic = [],
    lines = [],
    flares,
    halos = [],
    turned = [],
    gleams = [],
  } = entry as Record<string, unknown>;
  if (!listOf(meshes, isMesh) || !listOf(layers, isLayer)) return null;
  if (!listOf(alphaLayers, isBlended) || !listOf(moreLayers, isLayer)) return null;
  if (!listOf(shadedLayers, isLayer) || !listOf(insideLayers, isLayer)) return null;
  if (!listOf(cubeLayers, isLayer) || !listOf(volumeLayers, isLayer)) return null;
  if (!listOf(traffic, isTraffic) || !listOf(lines, isLines)) return null;
  if (![flares, halos, turned, gleams].every((rows) => listOf(rows, numbers))) return null;
  const rows = { flares, halos, turned, gleams };
  const added = { cubeLayers, volumeLayers };
  const later = { alphaLayers, moreLayers, shadedLayers, insideLayers, ...added };
  const lists = { layers, ...later, traffic, lines, ...rows };
  const { distortion: bends, signals, flareLive, spares } = entry as Record<string, unknown>;
  const dark = readEffectDraws(spares);
  const distortion = readDistortion(bends);
  return {
    meshes,
    ...lists,
    ...(distortion ? { distortion } : {}),
    ...(Array.isArray(signals) ? { signals } : {}),
    ...(numbers(flareLive) ? { flareLive } : {}),
    ...(dark ? { spares: dark } : {}),
  } as EffectDraws<string>;
}

export interface PackedLayer<Texture> {
  first: number;
  count: number;
  facing: number;
  solid: boolean;
  alpha: number;
  blended: boolean;
  twoSided: boolean;
  mirrored: boolean;
  inside: boolean;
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
  pulse: Pulse | null;
  moves: Moves | null;
  far: Moves | null;
  long: Moves | null;
  place: number[] | null;
  soft: Float32Array;
  frameNow: Float32Array;
  perVertex: boolean;
  lifted: boolean;
  second: PackedHalf<Texture> | null;
  glass: PackedGlass<Texture> | null;
  motion: PackedMotion<Texture> | null;
  twoColor: Float32Array | null;
  axis: Float32Array;
  haze: Float32Array | null;
  cube: PackedCube<Texture> | null;
  volume: PackedVolume<Texture> | null;
  live: LiveRuns | null;
}

export interface LiveRuns {
  signals: readonly unknown[];
  runs: unknown;
}

export interface PackedCube<Texture> {
  maps: Texture[];
  warp: Float32Array;
}

export interface PackedVolume<Texture> {
  maps: Texture[];
  tint: Float32Array;
  scrolls: Float32Array;
  center: Float32Array;
  round: boolean;
  size: number;
}

export interface PackedGlass<Texture> {
  maps: [roughness: Texture, glow: Texture];
  diffuse: Float32Array;
  fresnel: Float32Array;
  gloss: Float32Array;
  glow: Float32Array;
}

export interface PackedHalf<Texture> extends Moving {
  alpha: number;
  maps: [Texture, Texture, Texture];
  color: Float32Array;
  fresnel: Float32Array;
}

interface Moving {
  transforms: Float32Array;
  rates: Float32Array;
  rests: Float32Array;
  offsets: Float32Array;
}

function volume([a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0]: number[]): number {
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

const moving = ({
  transforms,
  scrolls: still,
  drift: scrolls = still,
}: Pick<EffectHalf<unknown>, 'transforms' | 'scrolls' | 'drift'>): Moving => {
  const scroll = (from: number) =>
    Float32Array.from(
      { length: MAPS * 2 },
      (_, i) => scrolls[(i >> 1) * 4 + from + (i & 1)] ?? 0
    );
  return {
    transforms: Float32Array.from(transforms),
    rates: scroll(0),
    rests: scroll(2),
    offsets: new Float32Array(MAPS * 2),
  };
};

function packedHalf<Texture>(half: EffectHalf<Texture> | undefined): PackedHalf<Texture> | null {
  const [first, last, mask] = half?.maps ?? [];
  if (!half || first === undefined || last === undefined || mask === undefined) return null;
  return {
    alpha: half.alpha,
    maps: [first, last, mask],
    color: Float32Array.from(half.color),
    fresnel: Float32Array.from(half.fresnel),
    ...moving(half),
  };
}

function packedGlass<Texture>(glass?: EffectGlass<Texture>): PackedGlass<Texture> | null {
  if (!glass) return null;
  return {
    maps: [glass.maps[0]!, glass.maps[1]!],
    diffuse: Float32Array.from(glass.diffuse),
    fresnel: Float32Array.from(glass.fresnel),
    gloss: Float32Array.from(glass.gloss),
    glow: Float32Array.from(glass.glow),
  };
}

function packedCube<Texture>(cube?: EffectCube<Texture>): PackedCube<Texture> | null {
  return cube ? { maps: cube.maps, warp: Float32Array.from(cube.warp) } : null;
}

function packedVolume<Texture>(volume?: EffectVolume<Texture>): PackedVolume<Texture> | null {
  if (!volume) return null;
  const { maps, tint, scrolls, center, size } = volume;
  return {
    maps,
    tint: Float32Array.from(tint),
    scrolls: Float32Array.from(scrolls),
    center: Float32Array.from({ length: 3 }, (_, i) => center[i] ?? 0),
    round: center.length === 3,
    size,
  };
}

export function packEffects<Texture>(given: readonly EffectDraws<Texture>[]): {
  vertices: Float32Array;
  indices: Uint32Array;
  layers: PackedLayer<Texture>[];
  flares: Float32Array<ArrayBuffer>;
  flareCount: number;
  flareRuns: number[];
  flareLive: (LiveRuns & { row: number })[];
  traffic: (TrafficDraw<Texture> & { warp: number })[];
  lines: (LineDraw<Texture> & { warp: number })[];
} {
  const sets = KINDS.flatMap((kind) => given.filter((set) => (set.warp ?? 0) === kind));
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
    for (const layer of layersOf(set)) {
      const start = firsts[layer.mesh];
      const [first, last = first, mask] =
        layer.maps.length === 2 ? [layer.maps[0], undefined, layer.maps[1]] : layer.maps;
      if (start === undefined || first === undefined || mask === undefined) continue;
      layers.push({
        first: start + layer.first,
        count: layer.count,
        facing: layer.facing,
        solid: layer.solid === 1,
        alpha: layer.alpha ?? 0,
        blended: (layer.alpha ?? 0) > 0 || (layer.second?.alpha ?? 0) > 0,
        twoSided: layer.twoSided === 1,
        mirrored: volume(layer.frame) < 0,
        inside: layer.inside === 1,
        clamp: layer.clamp === 1,
        single: layer.maps.length === 2 ? 1 : 0,
        part: layer.part ?? 0,
        warp: set.warp ?? 0,
        maps: [first, last, mask],
        frame: Float32Array.from(layer.frame.slice(0, FRAME_FLOATS)),
        origin: Float32Array.from(layer.frame.slice(FRAME_FLOATS)),
        color: Float32Array.from(layer.color),
        fresnel: Float32Array.from(layer.fresnel),
        ...moving(layer),
        perVertex: (layer.perVertex ?? layer.twoSided) === 1,
        lifted: layer.lifted === 1,
        second: packedHalf(layer.second),
        glass: packedGlass(layer.glass),
        motion: packedMotion(layer.motion),
        twoColor: layer.twoColor ? Float32Array.from(layer.twoColor) : null,
        axis: Float32Array.from(layer.axis ?? [0, 0, 0]),
        haze: layer.haze ? Float32Array.from(layer.haze) : null,
        cube: packedCube(layer.cube),
        volume: packedVolume(layer.volume),
        live: set.signals && layer.live ? { signals: set.signals, runs: layer.live } : null,
        pulse: layer.pulse ?? null,
        moves: layer.moves ?? null,
        far: layer.far ?? null,
        long: layer.long ?? null,
        place: layer.place ?? null,
        soft: Float32Array.from({ length: 4 }, (_, i) => layer.soft?.[i] ?? 0),
        frameNow: Float32Array.from(layer.frame.slice(0, FRAME_FLOATS)),
      });
    }
  }
  const flaresOf = (set: EffectDraws<Texture>) => [
    ...set.flares,
    ...(set.halos ?? []),
    ...(set.turned ?? []),
    ...(set.gleams ?? []),
  ];
  const flares = sets.flatMap(flaresOf);
  let row = 0;
  const flareLive = sets.flatMap((set) => {
    const first = row;
    row += flaresOf(set).length;
    const { signals, flareLive: runs } = set;
    return signals && runs ? [{ signals, runs, row: first }] : [];
  });
  return {
    vertices,
    indices,
    layers: [
      ...layers.filter(({ solid }) => solid),
      ...layers.filter(({ blended }) => blended),
      ...layers.filter(({ solid, blended }) => !solid && !blended),
    ],
    flares: Float32Array.from(
      flares.flatMap((flare) => Array.from({ length: FLARE_FLOATS }, (_, i) => flare[i] ?? 0))
    ),
    flareCount: flares.length,
    flareLive,
    traffic: sets.flatMap((set) =>
      (set.traffic ?? []).map((flight) => ({ ...flight, warp: set.warp ?? 0 }))
    ),
    lines: sets.flatMap((set) =>
      (set.lines ?? []).map((line) => ({ ...line, warp: set.warp ?? 0 }))
    ),
    flareRuns: KINDS.map((kind) =>
      sum(sets.filter((set) => (set.warp ?? 0) === kind).map((set) => flaresOf(set).length))
    ),
  };
}

export function applyPulse(
  {
    pulse,
    frame,
    frameNow,
    fresnel,
  }: Pick<PackedLayer<unknown>, 'pulse' | 'frame' | 'frameNow' | 'fresnel'>,
  time: number
): void {
  if (pulse === null) return;
  const { length, rows } = pulse;
  const at = ((time % length) + length) % length;
  let next = 1;
  while (next < rows.length - 1 && rows[next]![0]! < at) next++;
  const [from, to] = [rows[next - 1]!, rows[next]!];
  const along = Math.min(1, Math.max(0, (at - from[0]!) / (to[0]! - from[0]! || 1)));
  const value = (field: number) => from[field]! + (to[field]! - from[field]!) * along;
  for (let i = 0; i < frameNow.length; i++) frameNow[i] = frame[i]! * value(1 + Math.trunc(i / 3));
  for (let i = 0; i < fresnel.length; i++) fresnel[i] = value(4 + i);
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

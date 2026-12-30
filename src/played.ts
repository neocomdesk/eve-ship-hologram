import {
  layersOf,
  readEffectDraws,
  type EffectDraws,
  type EffectLayer,
  type Moves,
  type PackedLayer,
} from './effects.ts';

export interface Played<Texture> {
  length: number;
  times: number[];
  draws: EffectDraws<Texture>;
}

const FRAME_FLOATS = 9;
const FIELDS = {
  frame: 12,
  color: 3,
  fresnel: 3,
  transforms: 12,
  scrolls: 12,
  tint: 8,
} as const satisfies Record<keyof Moves, number>;

const isRow = (row: unknown, length: number) =>
  Array.isArray(row) && row.length === length && row.every(Number.isFinite);

export const rowsFit = (rows: number[][] | undefined, count: number, length: number) =>
  rows === undefined ||
  (Array.isArray(rows) &&
    (rows.length === count || rows.length === 1) &&
    rows.every((row) => isRow(row, length)));

export function movesFit(moves: Moves | undefined, count: number) {
  if (moves === undefined) return true;
  return Object.entries(FIELDS).every(([field, length]) =>
    rowsFit(moves[field as keyof Moves], count, length)
  );
}

export function readPlayed(entry: unknown): Played<string> | null {
  const { length, times } = (entry ?? {}) as Partial<Played<string>>;
  if (typeof length !== 'number' || !(length > 0)) return null;
  if (!Array.isArray(times) || times.length < 2 || !times.every(Number.isFinite)) return null;
  const draws = readEffectDraws(entry);
  if (!draws || !layersOf(draws).every(({ moves }) => movesFit(moves, times.length))) return null;
  return { length, times, draws };
}

const LISTS = [
  'layers',
  'alphaLayers',
  'moreLayers',
  'shadedLayers',
  'insideLayers',
  'cubeLayers',
  'volumeLayers',
] as const;

function withLayers<From, To>(
  draws: EffectDraws<From>,
  change: (layer: EffectLayer<From>) => EffectLayer<To>
): EffectDraws<To> {
  const lists = LISTS.map((list) => [list, (draws[list] ?? []).map(change)]);
  return { meshes: draws.meshes, flares: [], layers: [], ...Object.fromEntries(lists) };
}

export function withTextures<Texture>(
  draws: EffectDraws<string>,
  textures: ReadonlyMap<string, Texture>
): EffectDraws<Texture> {
  const worn = <Part extends { maps: string[] }>(part: Part) => ({
    ...part,
    maps: part.maps.map((map) => textures.get(map)!),
  });
  return withLayers<string, Texture>(draws, ({ second, glass, motion, cube, volume, ...layer }) => ({
    ...worn(layer),
    ...(second ? { second: worn(second) } : {}),
    ...(glass ? { glass: worn(glass) } : {}),
    ...(motion ? { motion: worn(motion) } : {}),
    ...(cube ? { cube: worn(cube) } : {}),
    ...(volume ? { volume: worn(volume) } : {}),
  }));
}

export function scaledDraws<Texture>(
  draws: EffectDraws<Texture>,
  scale: number
): EffectDraws<Texture> {
  const larger = (row: number[]) => row.map((value) => value * scale);
  const scaled = (moves: Moves) =>
    moves.frame ? { ...moves, frame: moves.frame.map(larger) } : moves;
  return withLayers<Texture, Texture>(draws, ({ frame, moves, far, long, soft, ...layer }) => ({
    ...layer,
    frame: larger(frame),
    ...(soft ? { soft: soft.map((value, i) => (i < 3 ? value * scale : value)) } : {}),
    ...(moves ? { moves: scaled(moves) } : {}),
    ...(far ? { far: scaled(far) } : {}),
    ...(long ? { long: scaled(long) } : {}),
  }));
}

export interface Reach {
  far: number;
  long: number;
}

const NEAR: Reach = { far: 0, long: 0 };

export function momentAt(times: readonly number[], time: number) {
  let next = times.findIndex((at) => at > time);
  if (next < 0) next = times.length - 1;
  next = Math.max(1, next);
  const [from, to] = [times[next - 1]!, times[next]!];
  const along = Math.min(1, Math.max(0, (time - from) / (to - from || 1)));
  return (rows: number[][] | undefined, i: number) => {
    if (!rows) return 0;
    if (rows.length === 1) return rows[0]![i]!;
    const [before, after] = [rows[next - 1]![i]!, rows[next]![i]!];
    return before + (after - before) * along;
  };
}

export function poseLayers(
  layers: readonly PackedLayer<unknown>[],
  times: readonly number[],
  time: number,
  reach = NEAR
) {
  const at = momentAt(times, time);
  for (const layer of layers) {
    const { moves, far, long, frameNow, origin, color, fresnel, transforms, rates, rests, volume } =
      layer;
    if (!moves) continue;
    const write = (field: keyof Moves, put: (i: number, value: number) => void) => {
      const rows = moves[field];
      if (!rows) return;
      for (let i = 0; i < FIELDS[field]; i++)
        put(i, at(rows, i) + at(far?.[field], i) * reach.far + at(long?.[field], i) * reach.long);
    };
    write('frame', (i, value) => {
      if (i < FRAME_FLOATS) frameNow[i] = value;
      else origin[i - FRAME_FLOATS] = value;
    });
    write('color', (i, value) => (color[i] = value));
    write('fresnel', (i, value) => (fresnel[i] = value));
    write('transforms', (i, value) => (transforms[i] = value));
    write('scrolls', (i, value) => {
      (i % 4 < 2 ? rates : rests)[(i >> 2) * 2 + (i % 2)] = value;
    });
    write('tint', (i, value) => {
      if (volume) volume.tint[i] = value;
    });
  }
}

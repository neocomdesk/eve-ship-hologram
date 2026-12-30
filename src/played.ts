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

function movesFit(moves: Moves | undefined, count: number) {
  if (moves === undefined) return true;
  return Object.entries(FIELDS).every(([field, length]) => {
    const rows = moves[field as keyof Moves];
    if (rows === undefined) return true;
    return Array.isArray(rows) && rows.length === count && rows.every((row) => isRow(row, length));
  });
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
  return withLayers<Texture, Texture>(draws, ({ frame, moves, ...layer }) => ({
    ...layer,
    frame: larger(frame),
    ...(moves
      ? { moves: { ...moves, ...(moves.frame ? { frame: moves.frame.map(larger) } : {}) } }
      : {}),
  }));
}

export function poseLayers(
  layers: readonly PackedLayer<unknown>[],
  times: readonly number[],
  time: number
) {
  let next = times.findIndex((at) => at > time);
  if (next < 0) next = times.length - 1;
  next = Math.max(1, next);
  const [from, to] = [times[next - 1]!, times[next]!];
  const along = Math.min(1, Math.max(0, (time - from) / (to - from || 1)));
  const write = (rows: number[][] | undefined, at: (i: number, value: number) => void) => {
    if (!rows) return;
    const [before, after] = [rows[next - 1]!, rows[next]!];
    for (let i = 0; i < before.length; i++) at(i, before[i]! + (after[i]! - before[i]!) * along);
  };
  for (const { moves, frameNow, origin, color, fresnel, transforms, rates, rests, volume } of layers) {
    if (!moves) continue;
    write(moves.frame, (i, value) => {
      if (i < FRAME_FLOATS) frameNow[i] = value;
      else origin[i - FRAME_FLOATS] = value;
    });
    write(moves.color, (i, value) => (color[i] = value));
    write(moves.fresnel, (i, value) => (fresnel[i] = value));
    write(moves.transforms, (i, value) => (transforms[i] = value));
    write(moves.scrolls, (i, value) => {
      (i % 4 < 2 ? rates : rests)[(i >> 2) * 2 + (i % 2)] = value;
    });
    write(moves.tint, (i, value) => {
      if (volume) volume.tint[i] = value;
    });
  }
}

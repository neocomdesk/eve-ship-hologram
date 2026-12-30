export const BOOSTER_FLOATS = 14;
export const MAX_BOOSTERS = 48;
export const SPRITE_FLOATS = 8;
export const PACKED_FLOATS = 16;

export interface CloseShape {
  colors: number[];
  speeds: number[];
  starts: number[];
  ends: number[];
}

export interface CloseLook {
  gradient: string;
  frequencies: number[];
  shapes: [CloseShape, CloseShape];
}

export interface CloseFlame<Map = string> {
  look: CloseLook;
  cells: number[];
  noise: Map;
  gradient: Map;
}

export interface BoosterLamp {
  offset: number;
  radius: number;
  color: number[];
}

export interface BoosterLook {
  glowScale: number;
  symHaloScale: number;
  haloScale: [number, number];
  glowColor: number[];
  warpGlowColor: number[];
  haloColor: number[];
  warpHaloColor: number[];
  color: number[];
  warpColor: number[];
  noise: [number, number];
  warpNoise: [number, number];
  scale: number[];
  atlas: [number, number];
  shape: string;
  gradient: string;
  close?: CloseLook;
  lamp?: BoosterLamp;
}

export interface Boosters<Map = string> {
  items: number[][];
  look: BoosterLook;
  sprite: Map;
  shape: Map;
  gradient: Map;
  glowNoise: number[];
  flameNoise: number[];
  close: CloseFlame<Map> | null;
  lampScales: number[];
}

export interface BoosterLooks {
  sprite: string;
  closeNoise?: string;
  glowNoise: number[];
  flameNoise: number[];
  races: Record<string, BoosterLook>;
}

const isNumbers = (value: unknown, length?: number): value is number[] =>
  Array.isArray(value) &&
  (length === undefined || value.length === length) &&
  value.every((item) => typeof item === 'number');

const isCloseShape = (value: unknown) => {
  const shape = value as Partial<CloseShape> | undefined;
  return (
    isNumbers(shape?.colors, 8) &&
    isNumbers(shape.speeds, 2) &&
    isNumbers(shape.starts, 6) &&
    isNumbers(shape.ends, 6)
  );
};

function readClose(
  look: CloseLook | undefined,
  noise: unknown,
  cells: unknown,
  boosters: number
): CloseFlame | null {
  if (
    typeof look?.gradient !== 'string' ||
    typeof noise !== 'string' ||
    !isNumbers(cells, boosters) ||
    !isNumbers(look.frequencies, 6) ||
    !Array.isArray(look.shapes) ||
    look.shapes.length !== 2 ||
    !look.shapes.every(isCloseShape)
  )
    return null;
  return { look, cells, noise, gradient: look.gradient };
}

export function readBoosters(
  entry: unknown,
  looks: unknown,
  faction: string | undefined
): Boosters | null {
  const hull = entry as
    | { items?: unknown; closeCells?: unknown; lampScales?: unknown; races?: Record<string, unknown> }
    | undefined;
  const all = looks as Partial<BoosterLooks> | undefined;
  const race = faction === undefined ? undefined : hull?.races?.[faction];
  const look = typeof race === 'string' ? all?.races?.[race] : undefined;
  const items = hull?.items;
  if (
    !look ||
    typeof all?.sprite !== 'string' ||
    !isNumbers(all.glowNoise) ||
    !isNumbers(all.flameNoise) ||
    !Array.isArray(items) ||
    items.length === 0 ||
    !items.every((item) => isNumbers(item, BOOSTER_FLOATS))
  )
    return null;
  return {
    items: items as number[][],
    look,
    sprite: all.sprite,
    shape: look.shape,
    gradient: look.gradient,
    glowNoise: all.glowNoise,
    flameNoise: all.flameNoise,
    close: readClose(look.close, all.closeNoise, hull?.closeCells, items.length),
    lampScales: isNumbers(hull?.lampScales, items.length) ? hull.lampScales : [],
  };
}

const seed = (i: number) => {
  const wave = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return wave - Math.floor(wave);
};

const length = (row: number[], from: number) => Math.hypot(row[from]!, row[from + 1]!, row[from + 2]!);

const FLARES = [
  { back: 2.5, halo: 0 },
  { back: 3, halo: 1 },
  { back: 3.01, halo: 1 },
] as const;

export function boosterSprites(items: number[][], look: BoosterLook, size: number): Float32Array {
  const sprites = new Float32Array(items.length * FLARES.length * SPRITE_FLOATS);
  items.forEach((row, i) => {
    const scale = Math.max(length(row, 3), length(row, 6));
    const metres = scale * size;
    const reach = length(row, 9) || 1;
    const shorten = metres < 3 ? metres / 3 : 1;
    const phase = seed(i) * 0.7;
    const sizes = [
      [look.glowScale, look.glowScale],
      [look.symHaloScale, look.symHaloScale],
      look.haloScale,
    ];
    FLARES.forEach(({ back, halo }, flare) => {
      const at = (i * FLARES.length + flare) * SPRITE_FLOATS;
      const away = (back * shorten) / size / reach;
      sprites.set(
        [
          row[0]! - row[9]! * away,
          row[1]! - row[10]! * away,
          row[2]! - row[11]! * away,
          scale * sizes[flare]![0]!,
          scale * sizes[flare]![1]!,
          halo + phase,
          halo,
          row[13]!,
        ],
        at
      );
    });
  });
  return sprites;
}

export function boosterLamps(
  { items, look: { lamp }, lampScales }: Pick<Boosters<unknown>, 'items' | 'look' | 'lampScales'>,
  size: number,
  intensity: number
): number[] {
  if (!lamp || lampScales.length !== items.length) return [];
  return items.flatMap((row, i) => {
    const radius =
      Math.max(length(row, 3), length(row, 6)) * lampScales[i]! * lamp.radius * intensity;
    return [
      ...[0, 1, 2].map((axis) => row[axis]! - row[9 + axis]! * lamp.offset),
      radius,
      ...lamp.color.map((value) => value * radius * size),
    ];
  });
}

export function packBoosters(
  items: number[][],
  follow: (engine: number) => number = (engine) => engine,
  closeCells: number[] = []
): Float32Array {
  const packed = new Float32Array(items.length * PACKED_FLOATS);
  items.forEach((row, i) => {
    packed.set(row.slice(0, 12), i * PACKED_FLOATS);
    packed[i * PACKED_FLOATS + 12] = row[12]!;
    packed[i * PACKED_FLOATS + 13] = seed(i + 101);
    packed[i * PACKED_FLOATS + 14] = follow(row[13]!);
    packed[i * PACKED_FLOATS + 15] = closeCells[i] ?? 0;
  });
  return packed;
}

export const MAX_EMITTER_PARTICLES = 4096;
export const EMITTER_BURST_FLOATS = 10;
const FILE_NAME = /^[\w.-]+$/;
const MAX_EMITTERS = 256;

interface Shared<Texture> {
  rate: number;
  slots: number;
  burst?: number[];
  start?: number;
  life: number[];
  at: number[];
  radius: number | number[];
  speed: number[];
  colours: number[];
  stretch: number;
  drag: number;
  attractor?: number[];
  maps: Texture[];
}

export interface GpuEmitter<Texture> extends Shared<Texture> {
  kind: 'gpu';
  direction: number[];
  cone: number[];
  radius: number;
  sizes: number[];
  variance: number;
  exponent: number;
  tile: number;
  gravity: number;
  turbulence: number[];
}

export interface SpriteEmitter<Texture> extends Shared<Texture> {
  kind: 'sprite' | 'mask';
  basis: number[];
  spawn: number[];
  aim: number[];
  radius: number[];
  phi: number[];
  theta: number[];
  size: number[];
  turn: number[];
  spin: number[];
  cell: number[];
  mass: number[];
  midpoint: number;
  factors: number[];
  ramp: number;
  push?: number[];
  layers?: number[];
  distance?: number[];
}

export type Emitter<Texture> = GpuEmitter<Texture> | SpriteEmitter<Texture>;

export interface EmitterSet<Texture> {
  centre: number[];
  size: number;
  emitters: Emitter<Texture>[];
}

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const numbers = (value: unknown, length: number) =>
  Array.isArray(value) && value.length === length && value.every(finite);

const lengths: Record<string, Record<string, number>> = {
  gpu: { direction: 3, cone: 2, sizes: 3, colours: 16, turbulence: 2 },
  sprite: {
    basis: 9,
    spawn: 3,
    aim: 9,
    radius: 2,
    phi: 2,
    theta: 2,
    size: 4,
    turn: 2,
    spin: 2,
    cell: 2,
    mass: 2,
    colours: 16,
    factors: 4,
    distance: 4,
  },
};
lengths.mask = { ...lengths.sprite, layers: 12 };
delete lengths.mask.distance;

const scalars: Record<string, string[]> = {
  gpu: ['radius', 'variance', 'exponent', 'tile', 'gravity'],
  sprite: ['midpoint', 'ramp'],
  mask: ['midpoint', 'ramp'],
};

const MAPS: Record<string, number> = { gpu: 2, sprite: 1, mask: 3 };

export function isEmitter(value: unknown): value is Emitter<string> {
  if (typeof value !== 'object' || value === null) return false;
  const emitter = value as Record<string, unknown>;
  const kind = emitter.kind as string;
  if (!(kind in MAPS)) return false;
  const { maps, burst, start, attractor, push } = emitter;
  return (
    Object.entries(lengths[kind]!).every(([name, length]) => numbers(emitter[name], length)) &&
    [...scalars[kind]!, 'stretch', 'drag'].every((name) => finite(emitter[name])) &&
    numbers(emitter.at, 3) &&
    numbers(emitter.life, 2) &&
    numbers(emitter.speed, 2) &&
    finite(emitter.rate) &&
    emitter.rate > 0 &&
    finite(emitter.slots) &&
    emitter.slots >= 1 &&
    emitter.slots <= MAX_EMITTER_PARTICLES &&
    (burst === undefined ||
      (numbers(burst, EMITTER_BURST_FLOATS) && (burst as number[])[0]! > 0)) &&
    (start === undefined || (finite(start) && start >= 0 && burst !== undefined)) &&
    (attractor === undefined || numbers(attractor, 4)) &&
    (push === undefined || numbers(push, 3)) &&
    Array.isArray(maps) &&
    maps.length === MAPS[kind] &&
    maps.every((file) => typeof file === 'string' && FILE_NAME.test(file))
  );
}

export function readEmitters(entry: unknown): EmitterSet<string> {
  const given = entry as { centre?: unknown; size?: unknown; emitters?: unknown } | null | undefined;
  const { centre, size, emitters } = given ?? {};
  if (!numbers(centre, 3) || !finite(size) || !(size > 0))
    return { centre: [0, 0, 0], size: 1, emitters: [] };
  const valid = Array.isArray(emitters) && emitters.length <= MAX_EMITTERS;
  return {
    centre: centre as number[],
    size,
    emitters: valid ? emitters.filter(isEmitter) : [],
  };
}

export function withFired<Texture>(
  rest: EmitterSet<Texture>,
  fired: EmitterSet<Texture>
): EmitterSet<Texture> {
  if (fired.emitters.length === 0) return rest;
  const { centre, size } = rest.emitters.length > 0 ? rest : fired;
  return { centre, size, emitters: [...rest.emitters, ...fired.emitters] };
}

export function firedClock(emitter: Emitter<unknown>, since: number): number | null {
  if (emitter.start === undefined) return since;
  const [period, length] = emitter.burst!;
  const local = since - emitter.start;
  if (local <= 0 || local % period! > length! + Math.max(...emitter.life)) return null;
  return local + period! - length!;
}

export const emitterFiles = <Texture>({ emitters }: EmitterSet<Texture>): Texture[] =>
  emitters.flatMap((emitter) => emitter.maps);

export function withEmitterMaps<From, To>(
  set: EmitterSet<From>,
  loaded: (file: From) => To | null | undefined
): EmitterSet<To> {
  return {
    ...set,
    emitters: set.emitters.flatMap((emitter) => {
      const maps = emitter.maps.flatMap((file) => loaded(file) ?? []);
      return maps.length === emitter.maps.length ? [{ ...emitter, maps } as Emitter<To>] : [];
    }),
  };
}

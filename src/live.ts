import { signalAt, type SignalAt } from './signals.ts';

const LAYER_RUN = 5;
const FLARE_RUN = 7;
const SOLO = 0;

type Numbers = Record<number, number>;

export interface Write {
  into: Numbers;
  at: number;
  signal: number;
  scale: number;
  offset: number;
  held: number;
}

interface LiveHalf {
  alpha: number;
  color: Float32Array;
  fresnel: Float32Array;
  transforms: Float32Array;
  rests: Float32Array;
}

export interface LiveLayer extends LiveHalf {
  frameNow: Float32Array;
  origin: Float32Array;
  second: LiveHalf | null;
  motion: { time: number } | null;
}

const HALF = [
  ['color', 3],
  ['fresnel', 3],
  ['alpha', 1],
] as const;
const PLACED = [
  ['transforms', 12],
  ['rests', 6],
] as const;
const FRAME = [
  ['frameNow', 9],
  ['origin', 3],
] as const;

function slotsOf(layer: LiveLayer): [into: Numbers, at: number][] {
  const spread = (from: object | null, fields: readonly (readonly [string, number])[]) =>
    fields.flatMap(([name, count]) => {
      const held = (from as Record<string, unknown> | null)?.[name];
      return Array.from({ length: count }, (_, i): [Numbers, number] =>
        held instanceof Float32Array ? [held, i] : [from as Numbers, name as unknown as number]
      );
    });
  const { second, motion } = layer;
  return [
    ...spread(layer, HALF),
    ...spread(layer, FRAME),
    ...spread(layer, PLACED),
    ...spread(second, HALF),
    ...spread(second, PLACED),
    ...spread(motion, [['time', 1]]),
  ];
}

const wholeNumbers = (value: unknown, run: number): value is number[] =>
  Array.isArray(value) &&
  value.length % run === 0 &&
  value.every((part) => typeof part === 'number' && isFinite(part));

function writesTo(
  target: [Numbers, number] | undefined,
  signal: number,
  count: number,
  scale: number,
  offset: number
): Write[] {
  const [into, at] = target ?? [];
  if (!into || at === undefined) return [];
  const held = into[at];
  if (held === undefined) return [];
  const share = count === SOLO ? 1 : held;
  return [{ into, at, signal, scale: scale * share, offset: offset * share, held }];
}

export function layerWrites(layer: LiveLayer, live: unknown): Write[] {
  if (!wholeNumbers(live, LAYER_RUN)) return [];
  const slots = slotsOf(layer);
  const writes: Write[] = [];
  for (let i = 0; i < live.length; i += LAYER_RUN) {
    const [signal, slot, count, scale, offset] = live.slice(i) as [number, number, number, number, number];
    for (let more = 0; more < Math.max(1, count); more++)
      writes.push(...writesTo(slots[slot + more], signal, count, scale, offset));
  }
  return writes;
}

export function flareWrites(flares: Float32Array, row: number, floats: number, live: unknown): Write[] {
  if (!wholeNumbers(live, FLARE_RUN)) return [];
  const writes: Write[] = [];
  for (let i = 0; i < live.length; i += FLARE_RUN) {
    const [signal, first, rows, slot, count, scale, offset] = live.slice(i) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    for (let down = 0; down < rows; down++)
      for (let more = 0; more < Math.max(1, count); more++) {
        const at = (row + first + down) * floats + slot + more;
        writes.push(...writesTo([flares, at], signal, count, scale, offset));
      }
  }
  return writes;
}

export interface Lively {
  signals: readonly unknown[];
  writes: Write[];
}

export type Live = ReturnType<typeof createLive>;

export function createLive(sets: readonly Lively[]) {
  const known = new Map<string, { read: SignalAt; writes: Write[] } | null>();
  for (const { signals, writes } of sets)
    for (const write of writes) {
      const key = JSON.stringify(signals[write.signal]);
      let own = known.get(key);
      if (own === undefined) {
        const read = signalAt(signals[write.signal]);
        own = read && { read, writes: [] };
        known.set(key, own);
      }
      own?.writes.push(write);
    }
  const reads = [...known.values()].filter((own) => own !== null);
  let last = 0;
  return {
    count: reads.length,
    apply(time: number): boolean {
      if (time === last || reads.length === 0) return false;
      last = time;
      for (const { read, writes } of reads) {
        const value = time === 0 ? 0 : read(time);
        for (const { into, at, scale, offset, held } of writes)
          into[at] = time === 0 ? held : offset + scale * value;
      }
      return true;
    },
  };
}

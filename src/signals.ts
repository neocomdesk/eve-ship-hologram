export type Signal = number | 't' | [name: string, ...parts: unknown[]];
export type SignalAt = (time: number) => number;

const LATTICE = 256;
const TWISTER_WORDS = 624;
const TWISTER_HALF = 397;

function twister(count: number): number[] {
  const words = new Uint32Array(TWISTER_WORDS);
  for (let i = 1; i < TWISTER_WORDS; i++) {
    const last = words[i - 1]!;
    words[i] = Math.imul(1812433253, last ^ (last >>> 30)) + i;
  }
  for (let i = 0; i < TWISTER_WORDS; i++) {
    const mixed = (words[i]! & 0x80000000) | (words[(i + 1) % TWISTER_WORDS]! & 0x7fffffff);
    const twist = mixed & 1 ? 0x9908b0df : 0;
    words[i] = words[(i + TWISTER_HALF) % TWISTER_WORDS]! ^ (mixed >>> 1) ^ twist;
  }
  return Array.from({ length: count }, (_, i) => {
    let word = words[i]!;
    word ^= word >>> 11;
    word ^= (word << 7) & 0x9d2c5680;
    word ^= (word << 15) & 0xefc60000;
    return (word ^ (word >>> 18)) >>> 0;
  });
}

let slopes: number[] | null = null;
const slopesOf = () =>
  (slopes ??= twister(LATTICE).map((word) => ((word % (LATTICE * 2)) - LATTICE) / LATTICE));

const wrapped = (value: number, length: number) => ((value % length) + length) % length;

function ripple(at: number, slope: number[]): number {
  const cell = Math.floor(at);
  const along = at - cell;
  const first = wrapped(cell, LATTICE);
  const from = along * slope[first]!;
  const to = (along - 1) * slope[(first + 1) % LATTICE]!;
  return from + along * along * (3 - 2 * along) * (to - from);
}

export function noiseAt(at: number, damping: number, frequency: number, octaves: number): number {
  const slope = slopesOf();
  let sum = 0;
  let size = 1;
  for (let octave = 0; octave < octaves; octave++) {
    sum += ripple(at, slope) * size;
    size /= damping;
    at *= frequency;
  }
  return (sum + 1) / 2;
}

export function keyedAt(keys: number[], at: number, loops: boolean): number {
  const first = keys[0]!;
  const last = keys[keys.length - 2]!;
  if (loops) at = first + wrapped(at - first, last - first);
  if (at <= first) return keys[1]!;
  if (at >= last) return keys[keys.length - 1]!;
  let next = 2;
  while (keys[next]! <= at) next += 2;
  const [from, low, to, high] = [keys[next - 2]!, keys[next - 1]!, keys[next]!, keys[next + 1]!];
  return low + ((high - low) * (at - from)) / (to - from);
}

const OPERATIONS: Record<string, (...given: number[]) => number> = {
  '+': (a, b) => a! + b!,
  '-': (a, b) => a! - b!,
  '*': (a, b) => a! * b!,
  '/': (a, b) => a! / b!,
  '<': (a, b) => Number(a! < b!),
  '<=': (a, b) => Number(a! <= b!),
  '>': (a, b) => Number(a! > b!),
  '>=': (a, b) => Number(a! >= b!),
  '==': (a, b) => Number(a === b),
  '!=': (a, b) => Number(a !== b),
  '&&': (a, b) => Number(a !== 0 && b !== 0),
  '||': (a, b) => Number(a !== 0 || b !== 0),
  '?': (test, then, otherwise) => (test === 0 ? otherwise! : then!),
  min: (a, b) => Math.min(a!, b!),
  max: (a, b) => Math.max(a!, b!),
  sin: Math.sin,
  cos: Math.cos,
  pow: (a, b) => Math.max(a!, 0) ** b!,
  wrap: (a, length) => wrapped(a!, length!),
  noise: (at, damping, frequency, octaves) => noiseAt(at!, damping!, frequency!, octaves!),
};
const KEYED = ['loop', 'hold'];

const isKeys = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length >= 4 &&
  value.length % 2 === 0 &&
  value.every((part) => typeof part === 'number') &&
  value[value.length - 2]! > value[0]!;

export function signalAt(signal: unknown): SignalAt | null {
  if (typeof signal === 'number') return () => signal;
  if (signal === 't') return (time) => time;
  if (!Array.isArray(signal)) return null;
  const [name, ...parts] = signal as [unknown, ...unknown[]];
  if (typeof name !== 'string') return null;
  if (KEYED.includes(name)) {
    const [keys, at] = [parts[0], signalAt(parts[1])];
    return isKeys(keys) && at ? (time) => keyedAt(keys, at(time), name === 'loop') : null;
  }
  const operation = Object.hasOwn(OPERATIONS, name) ? OPERATIONS[name] : undefined;
  const given = parts.map(signalAt);
  if (!operation || given.length === 0 || given.includes(null)) return null;
  const [a, b, c, d] = given as SignalAt[];
  return (time) => operation(a!(time), b?.(time) ?? 0, c?.(time) ?? 0, d?.(time) ?? 0);
}

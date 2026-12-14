export const BLOOM = {
  threshold: 0,
  sizeScale: 4,
  brightness: 0.2,
  steps: [
    [0.3, 0.3465],
    [1, 0.138],
    [2, 0.1176],
    [10, 0.066],
    [30, 0.066],
    [64, 0.061],
  ],
} as const;
export const MAX_BLOOM_TAPS = 128;
const UNCHARTED2 = { a: 0.125, b: 0.25, c: 0.1, d: 0.15, e: 0.021, f: 0.3, white: 2.5 };
export const BLOOM_WHITE = (({ a, b, c, d, e, f, white: x }) =>
  (x * (a * x + c * b) + d * e) / (x * (a * x + b) + d * f) - e / f)(UNCHARTED2);

export interface BloomLevel {
  width: number;
  height: number;
  tint: number;
  horizontal: Float32Array;
  vertical: Float32Array;
}

const spread = (x: number, sigma: number) => Math.exp((-Math.PI * 5 * x * x) / (sigma * sigma));

export function gaussianTaps(radius: number, texel: number): Float32Array {
  const sigma = Math.min(Math.max(radius, 0.0001), MAX_BLOOM_TAPS - 1);
  const reach = Math.ceil(sigma);
  const taps: number[] = [];
  let sum = 0;
  for (let i = -reach; i <= reach; i += 2) {
    const weight = spread(i, sigma);
    const next = i === reach ? 0 : spread(i + 1, sigma);
    const both = weight + next;
    if (both === 0) continue;
    const offset = (i + next / both) * texel;
    sum += both;
    if (offset < -1 || offset > 1) continue;
    taps.push(both, offset);
  }
  if (taps.length % 4 > 0) taps.push(0, 0);
  return Float32Array.from(taps, (value, i) => (i % 2 === 0 ? value / sum : value));
}

export function bloomLevels(width: number, height: number): BloomLevel[] {
  const levels: BloomLevel[] = [];
  const side = (value: number, scale: number) =>
    Math.max(1, Math.trunc(Math.fround(value) * Math.fround(scale)));
  for (let i = 0, scale = 0.5; i < BLOOM.steps.length; i++, scale /= 2) {
    if (Math.trunc(Math.min(width, height) * scale) === 0) break;
    const [size, tint] = BLOOM.steps[i]!;
    const level = { width: side(width, scale), height: side(height, scale) };
    const radius = Math.max(level.width, level.height) * BLOOM.sizeScale * size * 0.01;
    levels.push({
      ...level,
      tint: (tint * BLOOM.brightness) / BLOOM.steps.length,
      horizontal: gaussianTaps(radius, 1 / level.width),
      vertical: gaussianTaps(radius, 1 / level.height),
    });
  }
  return levels;
}

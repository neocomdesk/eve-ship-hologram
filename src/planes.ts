import { sum } from './math.ts';

export const PLANE_FLOATS = 32;
const TEXTURE_NUMBERS = 16;
const FIRST_TEXTURE_NUMBER = 9;
const CELL = FIRST_TEXTURE_NUMBER + TEXTURE_NUMBERS;
const TINT = CELL + 1;
const SCROLLS = [17, 18, 21, 22];
export const SCROLL_FLOATS = SCROLLS.length;
const BLINK = TINT + 1;
const STEADY = [1, 0, 1, 0];
const BLINK_FLOATS = STEADY.length;
const PART = BLINK + BLINK_FLOATS;

export interface PlaneRun {
  first: number;
  count: number;
}

export function packPlanes(
  sets: readonly { items: readonly number[][] }[],
  tints: readonly number[][]
): {
  data: Float32Array;
  runs: PlaneRun[];
  rates: Float32Array;
  blinks: Float32Array;
  parts: Float32Array;
} {
  const total = sum(sets.map((set) => set.items.length));
  const data = new Float32Array(total * PLANE_FLOATS);
  const rates = new Float32Array(total * SCROLL_FLOATS);
  const blinks = new Float32Array(total * BLINK_FLOATS);
  const parts = new Float32Array(total);
  const runs: PlaneRun[] = [];
  let first = 0;
  for (const { items } of sets) {
    runs.push({ first, count: items.length });
    items.forEach((item, i) => {
      const [px = 0, py = 0, pz = 0, x = 0, y = 0, z = 0, w = 1, width = 0, height = 0] = item;
      const at = (first + i) * PLANE_FLOATS;
      data.set(
        [
          (1 - 2 * (y * y + z * z)) * width,
          2 * (x * y - z * w) * height,
          2 * (x * z + y * w),
          px,
          2 * (x * y + z * w) * width,
          (1 - 2 * (x * x + z * z)) * height,
          2 * (y * z - x * w),
          py,
          2 * (x * z - y * w) * width,
          2 * (y * z + x * w) * height,
          1 - 2 * (x * x + y * y),
          pz,
          ...(tints[item[TINT] ?? 0] ?? [0, 0, 0]).slice(0, 3),
          item[CELL] ?? 0,
        ],
        at
      );
      data.set(item.slice(FIRST_TEXTURE_NUMBER, CELL), at + 16);
      rates.set(
        SCROLLS.map((index) => item[index] ?? 0),
        (first + i) * SCROLL_FLOATS
      );
      parts[first + i] = item[PART] ?? 0;
      blinks.set(
        STEADY.map((steady, k) => item[BLINK + k] ?? steady),
        (first + i) * BLINK_FLOATS
      );
    });
    first += items.length;
  }
  return { data, runs, rates, blinks, parts };
}

export function scrolled(out: Float32Array, rates: Float32Array, time: number): Float32Array {
  for (let i = 0; i < out.length; i++) out[i] = ((rates[i] ?? 0) * time) % 1;
  return out;
}

const fract = (value: number) => value - Math.floor(value);

function blink(rate: number, phase: number, mode: number, time: number): number {
  switch (Math.trunc(Math.abs(mode))) {
    case 1: {
      const at = fract(time * rate + phase);
      const up = rate < 0.002 ? 1 : rate * 0.05;
      const down = rate * 0.2;
      if (at < up) return at / up;
      return at < down ? 1 - (at - up) / (down - up) : 0;
    }
    case 2:
      return fract((phase + time) * rate);
    case 3:
      return 1 - fract((phase + time) * rate);
    case 4:
      return (Math.sin(2 * Math.PI * (fract(rate * time) + phase)) + 1) / 2;
    default:
      return 1;
  }
}

export function blinked(out: Float32Array, blinks: Float32Array, time: number): Float32Array {
  for (let i = 0; i < out.length; i++) {
    const at = i * BLINK_FLOATS;
    out[i] = blink(blinks[at] ?? 1, blinks[at + 1] ?? 0, blinks[at + 3] ?? 0, time);
  }
  return out;
}

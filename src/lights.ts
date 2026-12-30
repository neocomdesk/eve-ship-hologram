import type { Light } from './skin.ts';

export const MAX_LIGHTS = 8192;
export const LITE_LIGHTS = 1024;
export const LIGHT_VALUES = 12;
const HUE = 8;
const FALLOFF = 11;
const SIZE_RUN = 4;
const GUESSED_WIDTH = 0.28;
const GUESSED_MOST = 0.08;

type Rgb = [number, number, number];

const GUESSED: Record<number, Rgb> = { 1: [1, 0.12, 0.08], 7: [1, 0.7, 0.35] };
const WARM_WHITE: Rgb = [0.78, 0.9, 1];

export function saturated([r, g, b]: Rgb, saturation: number): Rgb {
  if (saturation === 1) return [r, g, b];
  const grey = r * 0.299 + g * 0.587 + b * 0.114;
  return [r, g, b].map((value) => grey + (value - grey) * saturation) as Rgb;
}

export function lightHues(
  lights: readonly Light[],
  palette: readonly Rgb[] | undefined,
  tones: readonly number[][] | null
): Rgb[] {
  return lights.map(([, , , , kind], i) => {
    if (!palette) return GUESSED[kind] ?? WARM_WHITE;
    const [intensity = 1, saturation = 1] = tones?.[i] ?? [];
    const colour = (palette[kind] ?? [0, 0, 0]).map((value) => value * intensity) as Rgb;
    return saturated(colour, saturation).map((value) => Math.min(Math.max(value, 0), 1)) as Rgb;
  });
}

type Size = readonly [least: number, most: number, falloff: number];

const guessedSize = ([, , , reach]: Light): Size => {
  const width = Math.min(reach, GUESSED_MOST) * GUESSED_WIDTH;
  return [width, width, 0];
};

export function lightSizes(lights: readonly Light[], runs: unknown): Size[] {
  const sizes: Size[] = [];
  if (Array.isArray(runs) && runs.every((value) => Number.isFinite(value) && value >= 0))
    for (let at = 0; at < runs.length && sizes.length <= lights.length; at += SIZE_RUN) {
      const [least = 0, most = 0, falloff = 0, count = 0] = runs.slice(at, at + SIZE_RUN);
      for (let i = 0; i < count && sizes.length <= lights.length; i++)
        sizes.push([least, most, falloff]);
    }
  return sizes.length === lights.length ? sizes : lights.map(guessedSize);
}

export function packLights(lights: readonly Light[], hues: readonly Rgb[], runs: unknown = null) {
  const sizes = lightSizes(lights, runs);
  const shown = lights.slice(0, MAX_LIGHTS);
  const packed = new Float32Array(shown.length * LIGHT_VALUES);
  shown.forEach((light, i) => {
    const [least, most, falloff] = sizes[i]!;
    const [x, y, z, , , rate, phase] = light;
    packed.set([x, y, z, least, most, rate, phase], i * LIGHT_VALUES);
    packed.set(hues[i] ?? [0, 0, 0], i * LIGHT_VALUES + HUE);
    packed[i * LIGHT_VALUES + FALLOFF] = falloff;
  });
  return packed;
}

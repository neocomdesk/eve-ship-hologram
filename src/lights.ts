import type { Light } from './skin.ts';

export const MAX_LIGHTS = 8192;
export const LITE_LIGHTS = 1024;
export const LIGHT_VALUES = 12;
const HUE = 8;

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

export function packLights(lights: readonly Light[], hues: readonly Rgb[]) {
  const shown = lights.slice(0, MAX_LIGHTS);
  const packed = new Float32Array(shown.length * LIGHT_VALUES);
  shown.forEach((light, i) => {
    packed.set(light, i * LIGHT_VALUES);
    packed.set(hues[i] ?? [0, 0, 0], i * LIGHT_VALUES + HUE);
  });
  return packed;
}

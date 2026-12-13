import type { Light } from './skin.ts';

export const MAX_LIGHTS = 1024;
export const LIGHT_VALUES = 8;

export function packLights(lights: readonly Light[]) {
  const shown = lights.slice(0, MAX_LIGHTS);
  const packed = new Float32Array(shown.length * LIGHT_VALUES);
  shown.forEach((light, i) => packed.set(light, i * LIGHT_VALUES));
  return packed;
}

export const SWITCH_MS = 1300;
const LAYER_SWAP = 0.5;

export type SkinTransition = 'blocks' | 'line';

export interface Running {
  kind: 'reveal' | 'sweep';
  progress: number;
}

export interface SkinStep {
  kind: 'reveal' | 'sweep' | 'instant';
  keep: boolean;
  from: number;
}

export function nextSkinStep(
  skinned: boolean,
  animate: boolean,
  running: Running | null
): SkinStep {
  if (!animate) return { kind: 'instant', keep: false, from: 1 };
  if (running?.kind === 'reveal') return { kind: 'reveal', keep: false, from: running.progress };
  if (!skinned) return { kind: 'reveal', keep: false, from: 0 };
  if (running && running.progress < LAYER_SWAP)
    return { kind: 'sweep', keep: false, from: running.progress };
  return { kind: 'sweep', keep: true, from: 0 };
}

export const layersDue = (progress: number) => progress >= LAYER_SWAP;

export const layerDip = (progress: number, changed: boolean) =>
  changed ? Math.min(1, Math.abs(1 - progress / LAYER_SWAP)) : 1;

const bitmapSize = (_key: string, value: unknown) =>
  typeof ImageBitmap !== 'undefined' && value instanceof ImageBitmap
    ? [value.width, value.height]
    : value;

export function layerLook(skin: {
  lights: unknown;
  lightTones: unknown;
  lightSizes?: unknown;
  cones: unknown;
  colors: { lightColors?: unknown; spotlight?: unknown };
  spotlights: unknown;
  planes: unknown;
  planeTints: unknown;
  haze?: unknown;
  hazeTints?: unknown;
  glows: unknown;
  glowTints: unknown;
  effects: unknown;
  smartLights: unknown;
}): string {
  return JSON.stringify(
    [
      skin.lights,
      skin.lightTones,
      skin.lightSizes,
      skin.cones,
      skin.colors.lightColors,
      skin.colors.spotlight,
      skin.spotlights,
      skin.planes,
      skin.planeTints,
      skin.haze,
      skin.hazeTints,
      skin.glows,
      skin.glowTints,
      skin.effects,
      skin.smartLights,
    ],
    bitmapSize
  );
}

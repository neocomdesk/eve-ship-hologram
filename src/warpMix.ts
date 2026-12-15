export const warpMix = (warp: number, hasWarpSet: boolean) => ({
  rest: 1 - warp,
  inWarp: hasWarpSet ? warp : 0,
});

export const WARP_LIGHT = [1, 99 / 255, 51 / 255] as const;

export const warpLightGlsl = `vec3(${WARP_LIGHT.map((value) => value.toFixed(4)).join(', ')})`;

export const WARP_RAMP_SECONDS = 2.5;

export const warpRampLength = (animate: boolean, clipLength: number | undefined) =>
  animate ? (clipLength || WARP_RAMP_SECONDS) : 0;

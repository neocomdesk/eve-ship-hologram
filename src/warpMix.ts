export const warpMix = (warp: number, hasWarpSet: boolean) => ({
  rest: 1 - warp,
  inWarp: hasWarpSet ? warp : 0,
});

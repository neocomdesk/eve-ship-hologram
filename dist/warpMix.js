export const warpMix = (warp, hasWarpSet) => ({
    rest: 1 - warp,
    inWarp: hasWarpSet ? warp : 0,
});

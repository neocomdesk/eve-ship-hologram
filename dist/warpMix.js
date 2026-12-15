export const warpMix = (warp, hasWarpSet) => ({
    rest: 1 - warp,
    inWarp: hasWarpSet ? warp : 0,
});
export const WARP_RAMP_SECONDS = 2.5;
export const warpRampLength = (animate, clipLength) => animate ? (clipLength || WARP_RAMP_SECONDS) : 0;

export declare const warpMix: (warp: number, hasWarpSet: boolean) => {
    rest: number;
    inWarp: number;
};
export declare const WARP_LIGHT: readonly [1, number, number];
export declare const warpLightGlsl: string;
export declare const WARP_RAMP_SECONDS = 2.5;
export declare const warpRampLength: (animate: boolean, clipLength: number | undefined) => number;

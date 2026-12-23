export declare const warpMix: (warp: number, hasWarpSet: boolean) => {
    rest: number;
    inWarp: number;
};
export declare const WARP_LIGHT: readonly [1, number, number];
export declare const warpLightGlsl: string;
export declare const WARP_RAMP_SECONDS = 2.5;
export declare const warpRampLength: (animate: boolean, clipLength: number | undefined) => number;
export declare const WARP_ENGINE_SECONDS = 1.5;
export declare const warpSequence: () => {
    engines: (seconds: number) => number;
    body: (seconds: number) => number;
    set(inWarp: boolean, animate: boolean, clipLength: number | undefined, seconds: number): number;
    moving: (seconds: number) => boolean;
};

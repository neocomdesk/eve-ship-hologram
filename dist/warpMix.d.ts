import { type Flight } from './shipSpeed.js';
export declare const warpMix: (warp: number, hasWarpSet: boolean, siege?: number, hasSiegeSet?: boolean) => {
    rest: number;
    inWarp: number;
    inSiege: number;
};
export declare const WARP_LIGHT: readonly [1, number, number];
export declare const warpLightGlsl: string;
export declare const WARP_RAMP_SECONDS = 2.5;
export declare const warpRampLength: (animate: boolean, clipLength: number | undefined) => number;
export declare const WARP_ENGINE_SECONDS = 1.5;
export declare const ramp: () => {
    at: (seconds: number) => number;
    start(target: number, starts: number, takes: number, now: number, value?: number): void;
    moving: (seconds: number) => boolean;
};
export interface WarpTiming {
    step?: number;
    into?: number[];
    outOf?: number[];
    rise?: number[];
    flight?: Flight | null;
}
export declare const warpSequence: () => {
    engines: (seconds: number) => number;
    lamps: (seconds: number) => number;
    body: (seconds: number) => number;
    colour: (seconds: number) => number;
    tune(next: WarpTiming): void;
    set(inWarp: boolean, animate: boolean, clipLength: number | undefined, seconds: number): number;
    moving: (seconds: number) => boolean;
};

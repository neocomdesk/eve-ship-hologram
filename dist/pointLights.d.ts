export declare const MAX_POINT_LIGHTS = 32;
export declare const MAX_LIGHT_PROFILES = 4;
export declare const PROFILE_SAMPLES = 32;
export declare const POINT_KNEE = 0.55;
export declare const POINT_PEAK = 0.8;
export interface PackedPointLights {
    count: number;
    block: Float32Array;
    spots: Float32Array;
    hues: Float32Array;
    aims: Float32Array;
    profiles: Float32Array;
    spreads: Float32Array;
}
export declare function packPointLights(entry: unknown, cones?: unknown, spotEntry?: unknown): PackedPointLights;
export declare function cappedLight(shed: readonly number[]): number[];

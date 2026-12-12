export declare const MAX_POINT_LIGHTS = 16;
export declare const POINT_KNEE = 0.55;
export declare const POINT_PEAK = 0.8;
export interface PackedPointLights {
    count: number;
    spots: Float32Array;
    hues: Float32Array;
}
export declare function packPointLights(entry: unknown): PackedPointLights;
export declare function cappedLight(shed: readonly number[]): number[];

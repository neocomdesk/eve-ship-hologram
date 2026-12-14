export declare const BLOOM: {
    readonly threshold: 0;
    readonly sizeScale: 4;
    readonly brightness: 0.2;
    readonly steps: readonly [readonly [0.3, 0.3465], readonly [1, 0.138], readonly [2, 0.1176], readonly [10, 0.066], readonly [30, 0.066], readonly [64, 0.061]];
};
export declare const MAX_BLOOM_TAPS = 128;
export declare const BLOOM_WHITE: number;
export interface BloomLevel {
    width: number;
    height: number;
    tint: number;
    horizontal: Float32Array;
    vertical: Float32Array;
}
export declare function gaussianTaps(radius: number, texel: number): Float32Array;
export declare function bloomLevels(width: number, height: number): BloomLevel[];

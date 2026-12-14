export declare const MAX_SPOTLIGHTS = 512;
export declare const SPOTLIGHT_NUMBERS = 25;
export declare const SPOTLIGHT_FLOATS = 28;
export interface SpotlightSet<Texture> {
    cone: Texture;
    glow: Texture;
    zOffset: number;
    items: number[][];
}
export declare function readSpotlights(sets: unknown): SpotlightSet<string>[];
export declare function packSpotlights(items: readonly number[][], slotOf: (cone: number) => number): Float32Array;

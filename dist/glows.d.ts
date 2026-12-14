export declare const GLOWS_PER_DRAW = 16;
export declare const GLOW_FLOATS = 20;
export interface GlowSet<Texture> {
    maps: Texture[];
    items: number[][];
}
export interface PackedGlows<Texture> {
    maps: [mask: Texture, glow: Texture];
    count: number;
    rows: Float32Array;
    looks: Float32Array;
    hues: Float32Array;
    rates: Float32Array;
    offsets: Float32Array;
    moved: Float32Array;
}
export declare function packGlows<Texture>(sets: readonly GlowSet<Texture>[], tints: readonly number[][]): PackedGlows<Texture>[];
export declare const slidPlace: (at: number, way: number, moved: number) => number;
export declare function moveGlows({ count, rates, offsets, moved, }: Pick<PackedGlows<unknown>, 'count' | 'rates' | 'offsets' | 'moved'>, time: number): Float32Array;

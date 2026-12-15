export declare const PLANE_FLOATS = 32;
export declare const SCROLL_FLOATS: number;
export interface PlaneRun {
    first: number;
    count: number;
}
export declare function packPlanes(sets: readonly {
    items: readonly number[][];
}[], tints: readonly number[][]): {
    data: Float32Array;
    runs: PlaneRun[];
    rates: Float32Array;
    blinks: Float32Array;
    parts: Float32Array;
};
export declare function scrolled(out: Float32Array, rates: Float32Array, time: number): Float32Array;
export declare function blinked(out: Float32Array, blinks: Float32Array, time: number): Float32Array;

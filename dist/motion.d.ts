export interface Loop {
    length: number;
    rows: number[][];
}
export interface EffectMotion<Texture> {
    maps: Texture[];
    atlas: number[];
    colors: number[];
    time: number;
    interpolate: number;
    ramp: number;
    clock?: Loop;
    flash?: Loop;
}
export interface PackedMotion<Texture> {
    maps: [flipbook: Texture, ramp: Texture, flow: Texture];
    atlas: Float32Array;
    colors: Float32Array;
    time: number;
    interpolate: number;
    ramp: number;
    clock: Loop | null;
    flash: Loop | null;
}
export declare function isMotion(value: unknown): value is EffectMotion<string>;
export declare function packedMotion<Texture>(motion?: EffectMotion<Texture>): PackedMotion<Texture> | null;
export declare function loopAt({ length, rows }: Loop, time: number): number;

export declare const FOG_FLOATS = 32;
export declare const FOG_INSTANCE_FLOATS: number;
export declare const MAX_FOG_PARTICLES = 256;
export interface FogDraw<Texture> {
    maps: [flipbook: Texture, ramp: Texture];
    atlas: [columns: number, rows: number];
    brightness: number;
    emitters: number[][];
}
export declare function readFog(entry: unknown): FogDraw<string>[];
export interface PackedFog<Texture> {
    instances: Float32Array;
    groups: {
        first: number;
        count: number;
        maps: [Texture, Texture];
        atlas: [number, number];
        brightness: number;
    }[];
}
export declare function packFog<Texture>(draws: readonly FogDraw<Texture>[]): PackedFog<Texture>;
export declare function slowFrames(limitMs?: number, frames?: number): (elapsedMs: number) => boolean;

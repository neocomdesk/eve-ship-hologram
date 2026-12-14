export declare const BOOSTER_FLOATS = 14;
export declare const MAX_BOOSTERS = 48;
export declare const SPRITE_FLOATS = 8;
export declare const PACKED_FLOATS = 16;
export interface BoosterLook {
    glowScale: number;
    symHaloScale: number;
    haloScale: [number, number];
    glowColor: number[];
    warpGlowColor: number[];
    haloColor: number[];
    warpHaloColor: number[];
    color: number[];
    warpColor: number[];
    noise: [number, number];
    warpNoise: [number, number];
    scale: number[];
    atlas: [number, number];
    shape: string;
    gradient: string;
}
export interface Boosters<Map = string> {
    items: number[][];
    look: BoosterLook;
    sprite: Map;
    shape: Map;
    gradient: Map;
    glowNoise: number[];
    flameNoise: number[];
}
export interface BoosterLooks {
    sprite: string;
    glowNoise: number[];
    flameNoise: number[];
    races: Record<string, BoosterLook>;
}
export declare function readBoosters(entry: unknown, looks: unknown, faction: string | undefined): Boosters | null;
export declare function boosterSprites(items: number[][], look: BoosterLook, size: number): Float32Array;
export declare function packBoosters(items: number[][], follow?: (engine: number) => number): Float32Array;

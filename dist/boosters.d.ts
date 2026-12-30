export declare const BOOSTER_FLOATS = 14;
export declare const MAX_BOOSTERS = 48;
export declare const SPRITE_FLOATS = 8;
export declare const PACKED_FLOATS = 16;
export interface CloseShape {
    colors: number[];
    speeds: number[];
    starts: number[];
    ends: number[];
}
export interface CloseLook {
    gradient: string;
    frequencies: number[];
    shapes: [CloseShape, CloseShape];
}
export interface CloseFlame<Map = string> {
    look: CloseLook;
    cells: number[];
    noise: Map;
    gradient: Map;
}
export interface BoosterLamp {
    offset: number;
    radius: number;
    color: number[];
}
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
    close?: CloseLook;
    lamp?: BoosterLamp;
}
export interface Boosters<Map = string> {
    items: number[][];
    look: BoosterLook;
    sprite: Map;
    shape: Map;
    gradient: Map;
    glowNoise: number[];
    flameNoise: number[];
    close: CloseFlame<Map> | null;
    lampScales: number[];
}
export interface BoosterLooks {
    sprite: string;
    closeNoise?: string;
    glowNoise: number[];
    flameNoise: number[];
    races: Record<string, BoosterLook>;
}
export declare function readBoosters(entry: unknown, looks: unknown, faction: string | undefined): Boosters | null;
export declare function boosterSprites(items: number[][], look: BoosterLook, size: number): Float32Array;
export declare function boosterLamps({ items, look: { lamp }, lampScales }: Pick<Boosters<unknown>, 'items' | 'look' | 'lampScales'>, size: number, intensity: number): number[];
export declare function packBoosters(items: number[][], follow?: (engine: number) => number, closeCells?: number[]): Float32Array;

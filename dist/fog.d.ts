export declare const FOG_FLOATS = 32;
export declare const BURST_FLOATS = 12;
export declare const FOG_INSTANCE_FLOATS: number;
export declare const MAX_FOG_PARTICLES = 256;
export declare const MASK_COLOURS = 32;
export interface FogDraw<Texture> {
    maps: [flipbook: Texture, ramp: Texture];
    atlas: [columns: number, rows: number];
    brightness: number;
    emitters: number[][];
    look?: number[];
    flow?: Texture;
    glow?: Texture;
    glowLook?: number[];
    bursts?: number[][];
    drag?: number;
}
export interface MaskDraw<Texture> {
    maps: [layer1: Texture, layer2: Texture, mask: Texture];
    colours: number[];
    emitters: number[][];
    bursts?: number[][];
    drag?: number;
}
export interface Particles<Texture> {
    draws: FogDraw<Texture>[];
    masks: MaskDraw<Texture>[];
}
export declare function readFog(entry: unknown): FogDraw<string>[];
export declare function readFlames(entry: unknown): Particles<string>;
export declare const particleFiles: <Texture>({ draws, masks }: Particles<Texture>) => Texture[];
export interface PackedFog<Draw> {
    instances: Float32Array;
    groups: {
        first: number;
        count: number;
        draw: Draw;
    }[];
}
export declare function packFog<Draw extends {
    emitters: number[][];
    bursts?: number[][];
}>(draws: readonly Draw[], carried?: number): PackedFog<Draw>;
export declare function slowFrames(limitMs?: number, frames?: number): (elapsedMs: number) => boolean;
export declare function particleShedding(fadeSeconds: number, gone?: {
    emitters?: () => void;
    fog?: () => void;
}): {
    reset(emitters: boolean, fog: boolean): void;
    shed(seconds: number): void;
    left: (seconds: number) => {
        emitters: number;
        fog: number;
    };
    readonly any: boolean;
};

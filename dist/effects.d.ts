export declare const EFFECT_VERTEX_FLOATS = 8;
export declare const FLARE_FLOATS = 20;
export interface Pulse {
    length: number;
    rows: number[][];
}
export interface EffectLayer<Texture> {
    mesh: number;
    first: number;
    count: number;
    facing: number;
    solid?: number;
    twoSided: number;
    clamp: number;
    maps: Texture[];
    frame: number[];
    color: number[];
    fresnel: number[];
    transforms: number[];
    scrolls: number[];
    part?: number;
    pulse?: Pulse;
}
export interface EffectDraws<Texture> {
    meshes: {
        vertices: number[];
        indices: number[];
    }[];
    layers: EffectLayer<Texture>[];
    flares: number[][];
    warp?: number;
}
export declare const warpWeight: (kind: number, warp: number) => number;
export interface EffectSet<Texture> extends EffectDraws<Texture> {
    group: string;
}
export declare function readEffectDraws(entry: unknown): EffectDraws<string> | null;
export interface PackedLayer<Texture> {
    first: number;
    count: number;
    facing: number;
    solid: boolean;
    twoSided: boolean;
    mirrored: boolean;
    clamp: boolean;
    single: number;
    part: number;
    warp: number;
    maps: [Texture, Texture, Texture];
    frame: Float32Array;
    origin: Float32Array;
    color: Float32Array;
    fresnel: Float32Array;
    transforms: Float32Array;
    rates: Float32Array;
    rests: Float32Array;
    offsets: Float32Array;
    pulse: Pulse | null;
    frameNow: Float32Array;
    fresnelNow: Float32Array;
}
export declare function packEffects<Texture>(given: readonly EffectDraws<Texture>[]): {
    vertices: Float32Array;
    indices: Uint32Array;
    layers: PackedLayer<Texture>[];
    flares: Float32Array;
    flareCount: number;
    flareRuns: number[];
};
export declare function beat({ pulse, frame, frameNow, fresnelNow, }: Pick<PackedLayer<unknown>, 'pulse' | 'frame' | 'frameNow' | 'fresnelNow'>, time: number): void;
export declare function layerOffsets({ rates, rests, offsets, clamp, }: Pick<PackedLayer<unknown>, 'rates' | 'rests' | 'offsets' | 'clamp'>, time: number): Float32Array;

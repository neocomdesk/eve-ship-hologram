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
    alpha?: number;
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
    soft?: number[];
}
export interface EffectDraws<Texture> {
    meshes: {
        vertices: number[];
        indices: number[];
    }[];
    layers: EffectLayer<Texture>[];
    alphaLayers?: EffectLayer<Texture>[];
    flares: number[][];
    halos?: number[][];
    turned?: number[][];
    warp?: number;
}
export declare const layersOf: <Texture>({ layers, alphaLayers }: EffectDraws<Texture>) => EffectLayer<Texture>[];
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
    alpha: number;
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
    soft: Float32Array;
    frameNow: Float32Array;
}
export declare function packEffects<Texture>(given: readonly EffectDraws<Texture>[]): {
    vertices: Float32Array;
    indices: Uint32Array;
    layers: PackedLayer<Texture>[];
    flares: Float32Array;
    flareCount: number;
    flareRuns: number[];
};
export declare function applyPulse({ pulse, frame, frameNow, fresnel, }: Pick<PackedLayer<unknown>, 'pulse' | 'frame' | 'frameNow' | 'fresnel'>, time: number): void;
export declare function layerOffsets({ rates, rests, offsets, clamp, }: Pick<PackedLayer<unknown>, 'rates' | 'rests' | 'offsets' | 'clamp'>, time: number): Float32Array;

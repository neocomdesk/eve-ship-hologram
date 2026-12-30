import { type Distortion } from './distortion.js';
import { type LineDraw } from './lines.js';
import { type TrafficDraw } from './traffic.js';
import { type EffectMotion, type PackedMotion } from './motion.js';
export declare const EFFECT_VERTEX_FLOATS = 8;
export declare const FLARE_FLOATS = 20;
export interface Pulse {
    length: number;
    rows: number[][];
}
export interface Moves {
    frame?: number[][];
    color?: number[][];
    fresnel?: number[][];
    transforms?: number[][];
    scrolls?: number[][];
    tint?: number[][];
}
export interface EffectLayer<Texture> {
    mesh: number;
    first: number;
    count: number;
    facing: number;
    solid?: number;
    inside?: number;
    alpha?: number;
    twoSided: number;
    clamp: number;
    maps: Texture[];
    frame: number[];
    color: number[];
    fresnel: number[];
    transforms: number[];
    scrolls: number[];
    drift?: number[];
    part?: number;
    pulse?: Pulse;
    moves?: Moves;
    far?: Moves;
    long?: Moves;
    place?: number[];
    soft?: number[];
    perVertex?: number;
    lifted?: number;
    second?: EffectHalf<Texture>;
    glass?: EffectGlass<Texture>;
    motion?: EffectMotion<Texture>;
    twoColor?: number[];
    axis?: number[];
    haze?: number[];
    cube?: EffectCube<Texture>;
    volume?: EffectVolume<Texture>;
    live?: number[];
}
export interface EffectGlass<Texture> {
    maps: Texture[];
    diffuse: number[];
    fresnel: number[];
    gloss: number[];
    glow: number[];
}
export interface EffectHalf<Texture> {
    alpha: number;
    maps: Texture[];
    color: number[];
    fresnel: number[];
    transforms: number[];
    scrolls: number[];
    drift?: number[];
}
export interface EffectCube<Texture> {
    maps: Texture[];
    warp: number[];
}
export interface EffectVolume<Texture> {
    maps: Texture[];
    tint: number[];
    scrolls: number[];
    center: number[];
    size: number;
}
export interface EffectDraws<Texture> {
    meshes: {
        vertices: number[];
        indices: number[];
    }[];
    layers: EffectLayer<Texture>[];
    alphaLayers?: EffectLayer<Texture>[];
    moreLayers?: EffectLayer<Texture>[];
    shadedLayers?: EffectLayer<Texture>[];
    insideLayers?: EffectLayer<Texture>[];
    cubeLayers?: EffectLayer<Texture>[];
    volumeLayers?: EffectLayer<Texture>[];
    traffic?: TrafficDraw<Texture>[];
    lines?: LineDraw<Texture>[];
    flares: number[][];
    halos?: number[][];
    turned?: number[][];
    gleams?: number[][];
    distortion?: Distortion<Texture>;
    signals?: unknown[];
    flareLive?: number[];
    spares?: EffectDraws<Texture>;
    warp?: number;
}
export declare const layersOf: <Texture>({ layers, alphaLayers, moreLayers, shadedLayers, insideLayers, cubeLayers, volumeLayers, }: EffectDraws<Texture>) => EffectLayer<Texture>[];
export declare const texturesOf: <Texture>(set: EffectDraws<Texture>) => Texture[];
export declare const layerMaps: <Texture>({ maps, second, glass, motion, cube, volume, }: EffectLayer<Texture>) => Texture[];
export interface Flight {
    speed: number;
    colour: number;
}
export declare const warpWeight: (kind: number, warp: number, siege?: number, { speed, colour }?: Flight) => number;
export interface EffectSet<Texture> extends EffectDraws<Texture> {
    group: string;
}
export declare const withSpares: <Set extends EffectSet<string>>(sets: readonly Set[]) => EffectSet<string>[];
export declare function readEffectDraws(entry: unknown): EffectDraws<string> | null;
export interface PackedLayer<Texture> {
    first: number;
    count: number;
    facing: number;
    solid: boolean;
    alpha: number;
    blended: boolean;
    twoSided: boolean;
    mirrored: boolean;
    inside: boolean;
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
    moves: Moves | null;
    far: Moves | null;
    long: Moves | null;
    place: number[] | null;
    soft: Float32Array;
    frameNow: Float32Array;
    perVertex: boolean;
    lifted: boolean;
    second: PackedHalf<Texture> | null;
    glass: PackedGlass<Texture> | null;
    motion: PackedMotion<Texture> | null;
    twoColor: Float32Array | null;
    axis: Float32Array;
    haze: Float32Array | null;
    cube: PackedCube<Texture> | null;
    volume: PackedVolume<Texture> | null;
    live: LiveRuns | null;
}
export interface LiveRuns {
    signals: readonly unknown[];
    runs: unknown;
}
export interface PackedCube<Texture> {
    maps: Texture[];
    warp: Float32Array;
}
export interface PackedVolume<Texture> {
    maps: Texture[];
    tint: Float32Array;
    scrolls: Float32Array;
    center: Float32Array;
    round: boolean;
    size: number;
}
export interface PackedGlass<Texture> {
    maps: [roughness: Texture, glow: Texture];
    diffuse: Float32Array;
    fresnel: Float32Array;
    gloss: Float32Array;
    glow: Float32Array;
}
export interface PackedHalf<Texture> extends Moving {
    alpha: number;
    maps: [Texture, Texture, Texture];
    color: Float32Array;
    fresnel: Float32Array;
}
interface Moving {
    transforms: Float32Array;
    rates: Float32Array;
    rests: Float32Array;
    offsets: Float32Array;
}
export declare function packEffects<Texture>(given: readonly EffectDraws<Texture>[]): {
    vertices: Float32Array;
    indices: Uint32Array;
    layers: PackedLayer<Texture>[];
    flares: Float32Array<ArrayBuffer>;
    flareCount: number;
    flareRuns: number[];
    flareLive: (LiveRuns & {
        row: number;
    })[];
    traffic: (TrafficDraw<Texture> & {
        warp: number;
    })[];
    lines: (LineDraw<Texture> & {
        warp: number;
    })[];
};
export declare function applyPulse({ pulse, frame, frameNow, fresnel, }: Pick<PackedLayer<unknown>, 'pulse' | 'frame' | 'frameNow' | 'fresnel'>, time: number): void;
export declare function layerOffsets({ rates, rests, offsets, clamp, }: Pick<PackedLayer<unknown>, 'rates' | 'rests' | 'offsets' | 'clamp'>, time: number): Float32Array;
export {};

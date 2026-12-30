export declare const MAX_EMITTER_PARTICLES = 4096;
export declare const EMITTER_BURST_FLOATS = 10;
interface Shared<Texture> {
    rate: number;
    slots: number;
    burst?: number[];
    start?: number;
    life: number[];
    at: number[];
    radius: number | number[];
    speed: number[];
    colours: number[];
    stretch: number;
    drag: number;
    attractor?: number[];
    maps: Texture[];
}
export interface GpuEmitter<Texture> extends Shared<Texture> {
    kind: 'gpu';
    direction: number[];
    cone: number[];
    radius: number;
    sizes: number[];
    variance: number;
    exponent: number;
    tile: number;
    gravity: number;
    turbulence: number[];
}
export interface SpriteEmitter<Texture> extends Shared<Texture> {
    kind: 'sprite' | 'mask';
    basis: number[];
    spawn: number[];
    aim: number[];
    radius: number[];
    phi: number[];
    theta: number[];
    size: number[];
    turn: number[];
    spin: number[];
    cell: number[];
    mass: number[];
    midpoint: number;
    factors: number[];
    ramp: number;
    push?: number[];
    layers?: number[];
    distance?: number[];
}
export type Emitter<Texture> = GpuEmitter<Texture> | SpriteEmitter<Texture>;
export interface EmitterSet<Texture> {
    centre: number[];
    size: number;
    emitters: Emitter<Texture>[];
}
export declare function isEmitter(value: unknown): value is Emitter<string>;
export declare function readEmitters(entry: unknown): EmitterSet<string>;
export declare function withFired<Texture>(rest: EmitterSet<Texture>, fired: EmitterSet<Texture>): EmitterSet<Texture>;
export declare function firedClock(emitter: Emitter<unknown>, since: number): number | null;
export declare const emitterFiles: <Texture>({ emitters }: EmitterSet<Texture>) => Texture[];
export declare function withEmitterMaps<From, To>(set: EmitterSet<From>, loaded: (file: From) => To | null | undefined): EmitterSet<To>;
export {};

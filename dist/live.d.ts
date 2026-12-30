type Numbers = Record<number, number>;
export interface Write {
    into: Numbers;
    at: number;
    signal: number;
    scale: number;
    offset: number;
    held: number;
}
interface LiveHalf {
    alpha: number;
    color: Float32Array;
    fresnel: Float32Array;
    transforms: Float32Array;
    rests: Float32Array;
}
export interface LiveLayer extends LiveHalf {
    frameNow: Float32Array;
    origin: Float32Array;
    second: LiveHalf | null;
    motion: {
        time: number;
    } | null;
}
export declare function layerWrites(layer: LiveLayer, live: unknown): Write[];
export declare function flareWrites(flares: Float32Array, row: number, floats: number, live: unknown): Write[];
export interface Lively {
    signals: readonly unknown[];
    writes: Write[];
}
export type Live = ReturnType<typeof createLive>;
export declare function createLive(sets: readonly Lively[]): {
    count: number;
    apply(time: number): boolean;
};
export {};

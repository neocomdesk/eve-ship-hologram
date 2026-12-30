import { type EffectDraws, type Moves, type PackedLayer } from './effects.js';
export interface Played<Texture> {
    length: number;
    times: number[];
    draws: EffectDraws<Texture>;
}
export declare const rowsFit: (rows: number[][] | undefined, count: number, length: number) => boolean;
export declare function movesFit(moves: Moves | undefined, count: number): boolean;
export declare function readPlayed(entry: unknown): Played<string> | null;
export declare function withTextures<Texture>(draws: EffectDraws<string>, textures: ReadonlyMap<string, Texture>): EffectDraws<Texture>;
export declare function scaledDraws<Texture>(draws: EffectDraws<Texture>, scale: number): EffectDraws<Texture>;
export interface Reach {
    far: number;
    long: number;
}
export declare function momentAt(times: readonly number[], time: number): (rows: number[][] | undefined, i: number) => number;
export declare function poseLayers(layers: readonly PackedLayer<unknown>[], times: readonly number[], time: number, reach?: Reach): void;

import { type EffectDraws, type PackedLayer } from './effects.js';
export interface Played<Texture> {
    length: number;
    times: number[];
    draws: EffectDraws<Texture>;
}
export declare function readPlayed(entry: unknown): Played<string> | null;
export declare function withTextures<Texture>(draws: EffectDraws<string>, textures: ReadonlyMap<string, Texture>): EffectDraws<Texture>;
export declare function scaledDraws<Texture>(draws: EffectDraws<Texture>, scale: number): EffectDraws<Texture>;
export declare function poseLayers(layers: readonly PackedLayer<unknown>[], times: readonly number[], time: number): void;

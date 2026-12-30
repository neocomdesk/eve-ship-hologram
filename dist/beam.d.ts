import { type EffectDraws, type PackedLayer } from './effects.js';
import { type Reach } from './played.js';
type Vec = [number, number, number];
type Span = [from: number, to: number];
export interface BeamFlare {
    place: number[];
    rows: number[][];
    far?: number[][];
    long?: number[][];
}
export interface Beam {
    start: Span;
    stop?: Span;
    hold?: Span;
    repeats?: boolean;
    times: number[];
    count: number;
    draws: EffectDraws<string>;
    flares: BeamFlare[];
}
export interface BeamMoment {
    since: number;
    ended: number | null;
    cycle: number;
}
export declare function readBeam(value: unknown): Beam | null;
export interface ShipBeam {
    beam: Beam;
    paced: boolean;
    bounds: number;
}
export declare function readShipBeam(value: unknown): ShipBeam | null;
export declare const beamSeconds: ({ start, stop, hold, repeats }: Beam) => {
    opens: number;
    closes: number;
};
export declare function beamTime({ start, stop, hold, repeats }: Pick<Beam, 'start' | 'stop' | 'hold' | 'repeats'>, { since, ended, cycle }: BeamMoment): number;
export interface Placing {
    axes: [Vec, Vec, Vec];
    at: Vec;
}
export declare function placings(from: Vec, to: Vec, scale: number): {
    places: Placing[];
    length: number;
};
export declare function loadedBeam<Texture>({ flares }: Beam, draws: EffectDraws<Texture>, scale: number): EffectDraws<Texture>;
export declare const reachOf: (distance: number, length: number) => Reach;
export declare function poseBeam({ times: moments, flares }: Pick<Beam, 'times' | 'flares'>, layers: readonly PackedLayer<unknown>[], rows: Float32Array, time: number, reach: Reach, scale: number, places: readonly (readonly Placing[])[]): void;
export {};

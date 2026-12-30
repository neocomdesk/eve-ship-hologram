import { type Placing } from './beam.js';
import type { FiredStretch, Shot, Vec } from './battery.js';
import { type Emitter } from './emitters.js';
export type Spark<Texture = string> = Emitter<Texture> & {
    place: [stretch: number, end: number];
    rates: number[][];
    most?: number;
    inherit?: number;
    fluid?: boolean;
    tints?: number[][];
};
export declare const readSparks: (value: unknown, stretches: number) => Spark[];
export declare const sparksEnd: (sparks: readonly Pick<Spark<unknown>, "place" | "rates">[], stretch: number) => number;
export declare function rowAt(rows: readonly number[][], time: number): number[];
export declare function emittedIn(rates: readonly number[][], from: number, to: number): number;
export declare const SPARK_FLOATS = 16;
export interface SparkPlace {
    axes: Placing['axes'];
    at: Vec;
    drift: Vec;
}
export interface SparkSource {
    emit(clock: number, place: SparkPlace, frame: {
        now: number;
        elapsed: number;
    }, random: () => number): number[];
}
export declare function sparkSource({ rates, life, most, }: Pick<Spark<unknown>, 'rates' | 'life' | 'most'>): SparkSource;
export declare function sparkClock({ weapon: { look }, since, ended, cycle }: Pick<Shot, 'weapon' | 'since' | 'ended' | 'cycle'>, time: number): number | null;
export declare function sparkPlace({ weapon: { look }, to }: Pick<Shot, 'weapon' | 'to'>, { from, facing }: Pick<FiredStretch, 'from' | 'facing'>, end: number): Placing;

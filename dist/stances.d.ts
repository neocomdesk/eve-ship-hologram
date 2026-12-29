import { type MoveEntry, type Riders } from './moves.js';
import type { Posed } from './pose.js';
export declare const STANCE_KINDS: readonly ["defense", "propulsion", "sharpshooter"];
export type StanceKind = (typeof STANCE_KINDS)[number];
export declare const WARP_KINDS: readonly ["rest", "warp"];
export type WarpKind = (typeof WARP_KINDS)[number];
export declare const isStanceKind: (kind: unknown) => kind is StanceKind;
export declare const isShift: (clip: string) => boolean;
export declare const STANCE_CLIPS: readonly string[];
export declare const WARP_CLIPS: readonly string[];
export type StanceEntry = Record<string, unknown>;
export interface Stances {
    parts: number[];
    riders: number[];
    clips: ReadonlyMap<string, Posed>;
    lengths: ReadonlyMap<string, number>;
}
export declare function unpackClips(entry: StanceEntry | null | undefined, names: readonly string[], moves: MoveEntry | null | undefined, vertices: number, lights: number, riders: Riders): Stances | null;
export declare const unpackStances: (entry: StanceEntry | null | undefined, moves: MoveEntry | null | undefined, vertices: number, lights: number, riders: Riders) => Stances | null;
export declare function overlayParts(into: Posed, from: Posed, parts: readonly number[], riders?: readonly number[]): void;
export interface StanceFrame {
    clip: string;
    seconds: number | null;
}
export declare class StanceDirector<K extends string = StanceKind> {
    private readonly length;
    private at;
    private to;
    private since;
    private next;
    private held;
    constructor(kind: NoInfer<K>, length: (clip: string) => number);
    get kind(): K;
    request(kind: K, starts: number, animate: boolean, now?: number): void;
    settlesAt(seconds: number): number;
    moving(seconds: number): boolean;
    private readonly shown;
    private shiftClip;
    frame(seconds: number): StanceFrame;
    private start;
    private settle;
}

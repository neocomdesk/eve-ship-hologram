import { type MoveEntry, type Riders } from './moves.js';
import type { Posed } from './pose.js';
export declare const STANCE_KINDS: readonly ["defense", "propulsion", "sharpshooter"];
export type StanceKind = (typeof STANCE_KINDS)[number];
export declare const isStanceKind: (kind: unknown) => kind is StanceKind;
export declare const STANCE_CLIPS: readonly string[];
export type StanceEntry = Record<string, unknown>;
export interface Stances {
    parts: number[];
    clips: ReadonlyMap<string, Posed>;
    lengths: ReadonlyMap<string, number>;
}
export declare function unpackStances(entry: StanceEntry | null | undefined, moves: MoveEntry | null | undefined, vertices: number, lights: number, riders: Riders): Stances | null;
export declare function overlayParts(into: Posed, from: Posed, parts: readonly number[]): void;
export interface StanceFrame {
    clip: string;
    seconds: number | null;
}
export declare class StanceDirector {
    private readonly length;
    private at;
    private to;
    private since;
    private next;
    constructor(kind: StanceKind, length: (clip: string) => number);
    get kind(): StanceKind;
    request(kind: StanceKind, seconds: number, animate: boolean): void;
    moving(seconds: number): boolean;
    frame(seconds: number): StanceFrame;
    private start;
    private settle;
}

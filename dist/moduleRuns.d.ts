export interface RunningModule {
    id: number;
    cycle: number;
}
export interface Play {
    time: number;
    strength: number;
}
export interface Moment {
    since: number;
    cycle: number;
    strength: number;
}
export declare const kick: (along: number) => number;
export type Runs = ReturnType<typeof createRuns>;
export declare function createRuns(): {
    want(next: readonly RunningModule[], moving: boolean): void;
    advance(elapsed: number, moving: boolean): void;
    readonly busy: boolean;
    kick(): number;
    moments(): Moment[];
    plays(length: number): Play[];
};

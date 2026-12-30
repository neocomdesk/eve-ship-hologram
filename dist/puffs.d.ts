export interface PuffRun {
    first: number;
    count: number;
}
export declare function createPuffRing(capacity: number, lasts: number): {
    add(count: number, now: number): PuffRun[];
    live(now: number): PuffRun[];
    clear(): void;
};

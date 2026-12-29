export interface AreaLook {
    cut: boolean;
    paint: number;
    heat: number[] | null;
    tone: number;
}
export declare const PLAIN_LOOK: AreaLook;
export interface AreaLooks {
    runs: number[][];
    looks: AreaLook[];
}
export declare function readAreaLooks(entry: unknown): AreaLooks | null;

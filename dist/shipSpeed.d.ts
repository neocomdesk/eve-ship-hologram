export type Flight = readonly [warpSpeed: number, maxVelocity: number, inertia: number];
export declare function readFlight(value: unknown): Flight | null;
export declare function warpExit([warpSpeed, maxVelocity, inertia]: Flight): {
    dropsOut: number;
    stops: number;
    speedRatio(since: number): number;
};
export declare const boosterLevel: (speedRatio: number) => number;

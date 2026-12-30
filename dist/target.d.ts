export declare const TARGET_ORBIT: {
    seconds: number;
    radii: number;
    least: number;
    bearing: number;
};
export declare const targetRange: (radius: number) => number;
export declare function targetAt(seconds: number, radius: number, centre: ArrayLike<number>): [number, number, number];

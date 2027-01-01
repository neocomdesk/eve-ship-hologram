export declare function createQuality(): {
    supersample: (wanted: number) => number;
    lower(used: number): boolean;
};
export type Quality = ReturnType<typeof createQuality>;

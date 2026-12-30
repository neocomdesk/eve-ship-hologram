export interface PatternTransform {
    position?: number[];
    scaling?: number[];
    rotation?: number[];
    isMirrored?: boolean;
}
export declare const isFlat: (scale: number) => boolean;
export declare function patternRows(transform: PatternTransform | null | undefined): number[] | null;

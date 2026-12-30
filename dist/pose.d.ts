export declare const MAX_BONES = 64;
export declare const MAX_TURRET_BONES = 20;
export declare const MAX_SPINS = 16;
export declare const MAX_LIGHT_BONES = 64;
export interface Posed {
    bones: Uint8Array;
    lights: Uint8Array;
    turns: Float32Array;
    shifts: Float32Array;
    moving: boolean;
    period: number;
    carry?: number;
    pose: (seconds: number | null) => void;
}
export declare function stillPose(bones?: number): Pick<Posed, 'turns' | 'shifts'>;
export declare function liveness(alive: boolean, posed: Pick<Posed, 'moving'> | null): {
    animating: boolean;
    posing: boolean;
};
interface Runs {
    bones: unknown;
    vertices: unknown;
    lights?: unknown;
}
export declare function unpackRuns(entry: Runs | null | undefined, most: number, vertices: number, lights: number, isRow: (row: number[]) => boolean, riders?: readonly (readonly [runs: unknown, count: number])[]): Pick<Posed, 'bones' | 'lights'> | null;
export declare function lightSlots(follows: Uint8Array, most?: number): {
    slots: Uint8Array<ArrayBuffer>;
    bones: Uint8Array<ArrayBuffer>;
};
export declare function copyBones(from: Pick<Posed, 'turns' | 'shifts'>, bones: Uint8Array, into: Pick<Posed, 'turns' | 'shifts'>): void;
export declare function loopTimes({ period, carry }: Pick<Posed, 'period' | 'carry'>): (number | null)[];
export declare function posedReach(placings: Float32Array[], stride: number, centre: ArrayLike<number>): number;
export declare function placeBone({ turns, shifts }: Pick<Posed, 'turns' | 'shifts'>, bone: number, x: number, y: number, z: number, w: number, px: number, py: number, pz: number, sx: number, sy: number, sz: number): void;
export declare function placedVertices({ bones, turns, shifts }: Pick<Posed, 'bones' | 'turns' | 'shifts'>, vertexData: Float32Array, stride: number): Float32Array<ArrayBuffer>;
export {};

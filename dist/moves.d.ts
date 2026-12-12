import { type Posed } from './pose.js';
export interface MoveEntry {
    unit: number;
    bones: number[][];
    vertices: number[];
    lights?: number[];
    cones?: number[];
    engines?: number[];
    carries?: number[];
}
export interface Riders {
    cones: number;
    engines: number;
}
export declare function turnAt(data: ArrayLike<number>, from: number, count: number, at: number, out: Float64Array): void;
export declare function shiftAt(data: ArrayLike<number>, from: number, count: number, at: number, out: Float64Array): void;
export declare function unpackMoves(entry: MoveEntry | null | undefined, vertices: number, lights: number, { cones, engines }?: Riders): Posed | null;

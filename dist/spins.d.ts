import { type Posed } from './pose.js';
export interface SpinEntry {
    bones: number[][];
    vertices: number[];
    lights?: number[];
}
export declare function unpackSpins(entry: SpinEntry | null | undefined, vertices: number, lights: number): Posed | null;

import { type Program } from './gl.js';
export declare function createHazeLayer(gl: WebGL2RenderingContext): {
    programs: Program[];
    set(items: number[][], tints: number[][]): void;
    draw(select: (program: Program) => void, fill: number, inWarp: number): void;
};

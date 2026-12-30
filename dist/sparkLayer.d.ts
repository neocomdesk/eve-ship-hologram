import type { Shot } from './battery.js';
import { type Program } from './gl.js';
import type { Arms } from './modules.js';
export interface SparkHull {
    centre: ArrayLike<number>;
    size: number;
}
export declare function createSparkLayer(gl: WebGL2RenderingContext, { centre, size }: SparkHull, random?: () => number): {
    load({ weapon, sparks }: Arms): void;
    clear: () => void;
    readonly busy: boolean;
    advance(elapsed: number, moving: boolean, shots: readonly Shot[]): void;
    draw(select: (program: Program) => void, fill: number, lite?: boolean): void;
};

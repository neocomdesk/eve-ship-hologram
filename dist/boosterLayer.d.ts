import { type Boosters } from './boosters.js';
import { type Program } from './gl.js';
export declare function createBoosterLayer(gl: WebGL2RenderingContext, hull: {
    centre: ArrayLike<number>;
    size: number;
}): {
    programs: readonly [Program, Program, Program];
    readonly shown: boolean;
    set(boosters: Boosters<ImageBitmap> | null): void;
    place: (follow: (engine: number) => number) => void;
    draw(select: (program: Program) => void, time: number, fill: number, warp: number, throttle: number): void;
};

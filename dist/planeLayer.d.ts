import { type Program } from './gl.js';
import type { Skin } from './skin.js';
export declare function createPlaneLayer(gl: WebGL2RenderingContext): {
    programs: Program[];
    set(sets: Skin["planes"], tints: Skin["planeTints"]): void;
    draw(select: (program: Program) => void, time: number, fill: number, steady: boolean): void;
};

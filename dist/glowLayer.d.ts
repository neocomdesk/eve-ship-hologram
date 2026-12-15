import type { TriangleRun } from './areaDraws.js';
import type { ShownHull } from './floatingPieces.js';
import { type Program } from './gl.js';
import type { Skin } from './skin.js';
export declare function createGlowLayer(gl: WebGL2RenderingContext, hull: Pick<ShownHull, 'centre' | 'size'>): {
    program: Program;
    set(sets: Skin["glows"], tints: Skin["glowTints"]): void;
    draw(select: (program: Program) => void, time: number, fill: number, runs: readonly TriangleRun[], warp: number): void;
};

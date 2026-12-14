import { type Program } from './gl.js';
import { type SpotlightSet } from './spotlights.js';
export declare function createSpotlightLayer(gl: WebGL2RenderingContext): {
    programs: Program[];
    readonly count: number;
    set(sets: readonly SpotlightSet<ImageBitmap>[]): void;
    follow(slotOfCone: (cone: number) => number): void;
    draw(select: (program: Program) => void, fill: number): void;
};

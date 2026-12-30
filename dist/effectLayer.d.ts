import { type Flight, type EffectDraws } from './effects.js';
import { type Program } from './gl.js';
export declare function createEffectLayer(gl: WebGL2RenderingContext, sky: () => WebGLTexture): {
    programs: Program[];
    setSun(towards: [number, number, number]): void;
    set(sets: readonly EffectDraws<ImageBitmap>[]): void;
    draw(select: (program: Program) => void, time: number, fill: number, warp?: number, under?: boolean, siege?: number, flight?: Flight): void;
};

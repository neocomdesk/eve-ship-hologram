import { type Flight, type EffectDraws, type PackedLayer } from './effects.js';
import { type Program } from './gl.js';
export declare function createEffectLayer(gl: WebGL2RenderingContext, sky: () => WebGLTexture): {
    programs: Program[];
    setSun(towards: [number, number, number]): void;
    another: () => {
        set(sets: readonly EffectDraws<ImageBitmap>[]): void;
        pose(change: (layers: readonly PackedLayer<unknown>[], flares: Float32Array) => void): void;
        draw(select: (program: Program) => void, time: number, fill: number, warp?: number, under?: boolean, siege?: number, flight?: Flight): void;
    };
    set(sets: readonly EffectDraws<ImageBitmap>[]): void;
    pose(change: (layers: readonly PackedLayer<unknown>[], flares: Float32Array) => void): void;
    draw(select: (program: Program) => void, time: number, fill: number, warp?: number, under?: boolean, siege?: number, flight?: Flight): void;
};
export type EffectBatch = ReturnType<ReturnType<typeof createEffectLayer>['another']>;

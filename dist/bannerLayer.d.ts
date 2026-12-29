import { type Program } from './gl.js';
import { type Banners, type Logos } from './banners.js';
export declare function createBannerLayer(gl: WebGL2RenderingContext): {
    programs: Program[];
    set(next: Banners<ImageBitmap> | null): void;
    wear(logos: Logos): void;
    lights(entry: readonly number[][]): number[];
    draw(select: (program: Program) => void, time: number, fill: number): void;
};

import { type Program } from './gl.js';
import { type Banners, type Logos } from './banners.js';
export declare function createBannerLayer(gl: WebGL2RenderingContext): {
    programs: Program[];
    set(next: Banners<ImageBitmap> | null): void;
    wear(logos: Logos): void;
    lights(entry: Pick<Banners<unknown>, "lights" | "inners">): Pick<Banners<unknown>, "lights" | "inners">;
    draw(select: (program: Program) => void, time: number, fill: number): void;
};

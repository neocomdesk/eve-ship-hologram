import type { Eye } from './camera.js';
import { type Program } from './gl.js';
import type { ShownHull } from './floatingPieces.js';
import type { Files } from './load.js';
export declare const GHOST_SHADERS: readonly [import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders, import("./shaders.ts").Shaders];
interface Backdrop {
    sky: WebGLTexture | null;
    clear: boolean;
}
export interface KeptSky {
    nebula: WebGLTexture;
    ready: boolean;
    backdrop: Backdrop;
    padding: number;
}
export declare function createGhost(gl: WebGL2RenderingContext, { hull, normalMaps, grid }: Files, clear: boolean, sky?: KeptSky | null): {
    hull: Program;
    light: {
        texture: WebGLTexture;
        mean: WebGLTexture;
        resolve: () => void;
        bind(): void;
        measure(): void;
    };
    textures: {
        nebula: WebGLTexture;
        normalMaps: WebGLTexture[];
        grid: WebGLTexture;
    };
    heights: [low: number, high: number];
    select: ({ position, view, lens }: Eye) => ({ program, uniform }: Program) => void;
    ground: (on: (program: Program) => void, seconds: number, space: number, solid: boolean) => void;
    drawLight: ({ program }: Program) => void;
    readonly pieces: ShownHull;
    readonly partTriangles: number[];
    readonly triangleCount: number;
    showPieces(next: ShownHull): void;
    draw(eye: Eye, seconds?: number): void;
    mirrored(seconds: number): {
        sky: WebGLTexture | null;
        mix: number;
    };
    shifting(): boolean;
    readonly sky: KeptSky;
    setSky(faces: ImageBitmap[]): void;
    setBackground(faces: ImageBitmap[] | null, clear: boolean, fade: boolean): void;
    setPadding(value: number): void;
};
export type Ghost = ReturnType<typeof createGhost>;
export {};

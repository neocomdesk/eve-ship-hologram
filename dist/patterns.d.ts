import { type PatternBlend } from './designs.js';
import type { PatternLayer } from './paints.js';
export declare const MAX_PATTERN_LAYERS = 2;
export declare function patternUniforms(layers: readonly PatternLayer<unknown>[], blend?: PatternBlend): {
    blend: number;
    rows: number[];
    mirror: number[];
    border: (0 | 1)[];
    targets: number[];
    source: number[];
    diffuse: number[];
    fresnel: number[];
    gloss: number[];
};
interface SkinProgram {
    program: WebGLProgram;
    uniform(name: string): WebGLUniformLocation | null;
}
export declare function createPatterns(gl: WebGL2RenderingContext, skin: SkinProgram, plain: WebGLTexture): {
    set(layers: readonly PatternLayer<ImageBitmap>[], blend?: PatternBlend): void;
    bind(): void;
    patterned(on: boolean): void;
};
export {};

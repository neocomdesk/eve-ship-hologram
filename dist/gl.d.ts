export declare const LIGHT_SAMPLES = 4;
export interface Program {
    program: WebGLProgram;
    uniform: (name: string) => WebGLUniformLocation | null;
}
export type Shaders = readonly [vertex: string, fragment: string];
export declare const madePrograms: (gl: WebGL2RenderingContext) => Program[];
export declare function keptBy<Made>(gl: WebGL2RenderingContext, make: (gl: WebGL2RenderingContext) => Made): Made;
export declare const forgetKept: (gl: WebGL2RenderingContext) => undefined;
export declare function createProgram(gl: WebGL2RenderingContext, shaders: Shaders): Program;
export declare function compileAhead(gl: WebGL2RenderingContext, list: readonly Shaders[], signal: AbortSignal): Promise<void>;
export declare function createTexture(gl: WebGL2RenderingContext, images: ImageBitmap[], texture?: WebGLTexture): WebGLTexture;
export declare function createVolume(gl: WebGL2RenderingContext, slices: ImageBitmap): WebGLTexture;
export declare function createTextureMemo(gl: WebGL2RenderingContext): {
    clear(): void;
    of(image: ImageBitmap): WebGLTexture;
    cube(faces: ImageBitmap[]): WebGLTexture;
    volume(slices: ImageBitmap): WebGLTexture;
};
export declare const depthCopy: (gl: WebGL2RenderingContext) => {
    take: () => {
        texture: WebGLTexture;
        width: number;
        height: number;
    };
    spoil: () => undefined;
};
export declare function addingLight(gl: WebGL2RenderingContext, on: boolean): void;
export declare function drawOver(gl: WebGL2RenderingContext, covers: WebGLUniformLocation | null, count: number): void;
export declare function createPlainTexture(gl: WebGL2RenderingContext, rgba: number[]): WebGLTexture;
export declare function createRow(gl: WebGL2RenderingContext, values: number[]): WebGLTexture;
export declare function createFlatTexture(gl: WebGL2RenderingContext, image: ImageBitmap): WebGLTexture;
export declare function createLightBuffer(gl: WebGL2RenderingContext): {
    texture: WebGLTexture;
    mean: WebGLTexture;
    resolve: () => void;
    bind(): void;
    measure(): void;
};

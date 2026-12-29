export declare const LIGHT_SAMPLES = 4;
export interface Program {
    program: WebGLProgram;
    uniform: (name: string) => WebGLUniformLocation | null;
}
export declare function createProgram(gl: WebGL2RenderingContext, [vertex, fragment]: readonly [string, string]): Program;
export declare function createTexture(gl: WebGL2RenderingContext, images: ImageBitmap[]): WebGLTexture;
export declare function createTextureMemo(gl: WebGL2RenderingContext): {
    clear(): void;
    of(image: ImageBitmap): WebGLTexture;
};
export declare function createDepthCopy(gl: WebGL2RenderingContext): () => {
    texture: WebGLTexture;
    width: number;
    height: number;
};
export declare function addingLight(gl: WebGL2RenderingContext, on: boolean): void;
export declare function createPlainTexture(gl: WebGL2RenderingContext, rgba: number[]): WebGLTexture;
export declare function createFlatTexture(gl: WebGL2RenderingContext, image: ImageBitmap): WebGLTexture;
export declare function createLightBuffer(gl: WebGL2RenderingContext): {
    texture: WebGLTexture;
    mean: WebGLTexture;
    resolve: () => void;
    bind(): void;
    measure(): void;
};

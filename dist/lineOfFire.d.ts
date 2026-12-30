export interface Solid {
    vertexData: Float32Array;
    indices: Uint32Array;
}
export declare function lineOfFire(solid: Solid): (from: ArrayLike<number>, to: ArrayLike<number>) => boolean;

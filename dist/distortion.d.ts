export declare const DISTORTION_VERTEX_FLOATS = 14;
export interface DistortionLayer<Texture> {
    mesh: number;
    first: number;
    count: number;
    facing: number;
    maps: Texture[];
    frame: number[];
    factors: number[];
    fresnel: number[];
    transforms: number[];
    scrolls: number[];
    part?: number;
    axis?: number[];
}
export interface Distortion<Texture> {
    warp?: number;
    meshes: {
        vertices: number[];
        indices: number[];
    }[];
    layers: DistortionLayer<Texture>[];
}
export interface PackedDistortion<Texture> {
    first: number;
    count: number;
    facing: number;
    part: number;
    warp: number;
    axis: Float32Array;
    mirrored: boolean;
    maps: [normal: Texture, mask: Texture];
    frame: Float32Array;
    origin: Float32Array;
    factors: Float32Array;
    fresnel: Float32Array;
    transforms: Float32Array;
    rates: Float32Array;
    rests: Float32Array;
    offsets: Float32Array;
}
export declare function readDistortion(entry: unknown): Distortion<string> | null;
export declare function packDistortion<Texture>(given: readonly Distortion<Texture>[]): {
    vertices: Float32Array;
    indices: Uint32Array;
    layers: PackedDistortion<Texture>[];
};

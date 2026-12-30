export declare const POSITION_STEPS = 65535;
export declare const NORMAL_STEPS = 255;
export declare const UV_STEPS = 1024;
export declare const VERTEX_COLUMNS = 4;
export declare const VALUE_BYTES = 3;
export interface HullHeader {
    centre: number[];
    size: number;
    radius: number;
    origin: number[];
    step: number;
    positions: number;
    vertices: number;
    parts: {
        triangles: number;
    }[];
}
export interface Hull extends HullHeader {
    vertexData: Float32Array<ArrayBuffer>;
    indices: Uint32Array<ArrayBuffer>;
}
export declare function unpackHull(data: ArrayBuffer): Hull;
export declare function hullBox({ vertexData, centre, size }: Hull): {
    low: number[];
    high: number[];
};
export declare function heightSpan(hull: Hull): [low: number, high: number];

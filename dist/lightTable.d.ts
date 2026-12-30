import { type PackedPointLights } from './pointLights.js';
export declare const TABLE_WIDTH = 1024;
export declare const GRID_CELLS = 8192;
export declare const DIRECTED = 32768;
export declare const RIDES = 16384;
export declare const POWERED = 8192;
export declare const COUNT_BITS = 12;
export declare const PROFILE_BASE: number;
export declare const LIGHT_BASE: number;
export declare const LIGHT_TEXELS = 4;
export declare const RIDER_SLACK = 0.02;
export interface Box {
    low: number[];
    high: number[];
}
export interface LightGrid {
    cells: number[];
    low: number[];
    scale: number[];
}
export declare function gridOver({ low, high }: Box): LightGrid;
export declare function placeLights(table: Uint32Array<ArrayBuffer>, { spots, hues, aims, spreads }: PackedPointLights, count: number): void;
export declare const strayed: ({ spots, riders }: PackedPointLights, binned: Float32Array) => boolean;
export declare function lightTable(grid: LightGrid, lights: PackedPointLights, count: number, held?: Uint32Array<ArrayBuffer>): Uint32Array<ArrayBuffer>;
export declare function createLightTable(gl: WebGL2RenderingContext, unit: number): {
    bind: () => void;
    release: () => void;
    write(grid: LightGrid, lights: PackedPointLights, count?: number): void;
    drop: () => void;
};
export type LightTable = ReturnType<typeof createLightTable>;

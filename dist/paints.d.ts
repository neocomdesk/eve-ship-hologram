import type { DesignLook } from './designs.js';
import type { SkinColors, SkinMaterial, SkinSource } from './skin.js';
export interface SkinChoice {
    skinId: number;
    name: string;
    materialSetId: number;
}
export interface PatternLayer<Mask> {
    mask: Mask;
    modes: [u: number, v: number];
    source: number;
    targets: [number, number, number, number];
    material: SkinMaterial | null;
    rows: number[];
}
export interface Paint {
    colors: SkinColors | null;
    materials: (SkinMaterial | null)[] | null;
    parts: (string | null)[] | null;
    normals: Record<string, string>;
    surfaces: Record<string, string>;
    pattern: PatternLayer<string>[];
    look: Record<string, unknown> | null;
    design?: DesignLook;
}
interface PaintFile {
    colors?: SkinColors;
    materials?: (SkinMaterial | null)[];
    parts?: Record<string, (string | null)[]>;
    normals?: Record<string, string>;
    surfaces?: Record<string, string>;
    looks?: Record<string, Record<string, unknown>>;
    pattern?: {
        layers?: unknown[];
        hulls?: Record<string, (number[] | null)[]>;
        hullMaterials?: Record<string, (SkinMaterial | null)[]>;
    };
}
export declare function patternLayers(file: PaintFile['pattern'], hull: string): PatternLayer<string>[];
export declare function wornColors(colors: SkinColors, materials: Paint['materials'], blocked?: Record<string, number>): SkinColors;
export interface Paints {
    choices(typeId: number): Promise<SkinChoice[]>;
    paint(typeId: number, materialSetId: number, signal: AbortSignal, body?: SkinSource): Promise<Paint | null>;
}
export declare function paintSource(skins: SkinSource): Paints;
export {};

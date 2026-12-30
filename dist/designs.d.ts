import type { Paint } from './paints.js';
import type { SkinMaterial, SkinSource } from './skin.js';
export declare const PATTERN_BLENDS: readonly ["normal", "subtract", "exclusion", "nested", "nested_inverted"];
export type PatternBlend = (typeof PATTERN_BLENDS)[number];
interface Vector {
    x: number;
    y: number;
    z: number;
}
export interface DesignPattern {
    id: number;
    configuration: {
        projection: {
            slot1: boolean;
            slot2: boolean;
            slot3: boolean;
            slot4: boolean;
        };
        transform: {
            position: Vector;
            rotation: Vector & {
                w: number;
            };
            scaling: Vector;
        };
        mirrored: boolean;
    };
}
export interface SkinDesign {
    ship_type_id: number;
    layout: {
        slots: ReadonlyArray<{
            id: number;
            configuration: {
                nanocoating?: {
                    id: number;
                };
                pattern?: DesignPattern;
            };
        }>;
        pattern_blend_mode?: PatternBlend;
    };
}
interface PlacedPattern {
    id: number;
    slots: boolean[];
    position: number[];
    rotation: number[];
    scaling: number[];
    isMirrored: boolean;
}
export interface ParsedDesign {
    typeId: number;
    blend: PatternBlend;
    coats: Record<number, number>;
    patterns: Record<number, PlacedPattern>;
}
export type DesignRefusal = 'malformed' | 'other-hull' | 'hull-takes-no-design' | 'no-designs' | 'unavailable' | 'hull-unpainted';
export type DesignGap = 'unknown-material' | 'unknown-pattern' | 'mask-unavailable';
export type DesignReport = {
    result: 'drawn';
} | {
    result: 'partial';
    missing: DesignGap[];
} | {
    result: 'refused';
    reason: DesignRefusal;
};
export declare class DesignRefused extends Error {
    readonly reason: DesignRefusal;
    constructor(reason: DesignRefusal);
}
export interface DesignLook {
    blend: PatternBlend;
    dark: number;
    missing: DesignGap[];
}
export interface DesignFile {
    types: Record<string, number>;
    slots: Record<string, number[]>;
    materials: Record<string, SkinMaterial>;
    patterns: Record<string, {
        mask: string;
        modes: [u: number, v: number];
    }>;
}
export declare function parseDesign(value: unknown): ParsedDesign | null;
export declare function designPaint(design: ParsedDesign, file: DesignFile, typeId: number, own: readonly SkinMaterial[]): Paint;
export interface Designs {
    paint(typeId: number, design: unknown): Promise<Paint>;
}
export declare function designSource(skins: SkinSource): Designs;
export declare function designReport(worn: DesignLook | null, refusal: DesignRefusal | null): DesignReport;
export {};

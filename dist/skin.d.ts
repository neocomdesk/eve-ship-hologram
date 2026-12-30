import { type Flight } from './shipSpeed.js';
import type { WarpTiming } from './warpMix.js';
import { type EffectDraws, type EffectSet } from './effects.js';
import { type AreaLooks } from './areaLooks.js';
import { type Banners } from './banners.js';
import { type Boosters } from './boosters.js';
import { type FogDraw, type Particles } from './fog.js';
import { type EmitterSet } from './emitters.js';
import type { GlowSet } from './glows.js';
import type { MoveEntry } from './moves.js';
import type { LightInners, LightWaves } from './pointLights.js';
import type { StanceEntry } from './stances.js';
import type { SpinEntry } from './spins.js';
import { type SpotlightSet } from './spotlights.js';
import type { DesignLook } from './designs.js';
import { type Paint, type PatternLayer } from './paints.js';
import { type PlacedTurrets } from './turretLoad.js';
import type { Subsystems } from './turrets.js';
type Rgb = [number, number, number];
export interface SkinMaterial {
    diffuse: Rgb;
    fresnel: Rgb;
    dust: Rgb;
    gloss: number;
}
export interface AreaColors {
    materials: [SkinMaterial, SkinMaterial, SkinMaterial, SkinMaterial];
    glow: Rgb;
}
export interface SkinColors extends AreaColors {
    areas?: Record<string, AreaColors>;
    spotlight?: Rgb[];
    turretUsage?: number[];
    lightColors?: Rgb[];
    heat?: Rgb[];
}
export declare function turretMaterials({ materials, turretUsage }: SkinColors): AreaColors['materials'];
export type Cone = [
    x: number,
    y: number,
    z: number,
    length: number,
    width: number,
    intensity: number,
    tone: number
];
export type Light = [
    x: number,
    y: number,
    z: number,
    size: number,
    kind: number,
    rate: number,
    phase: number
];
export interface SkinDecal {
    rows: number[];
    axis: number[];
}
export interface PlaneSet<Texture> {
    maps: Texture[];
    haze: number;
    atlas: number;
    items: number[][];
}
export declare function skinBitmaps(skin: Skin): (ImageBitmap | null | undefined)[];
export interface Finish {
    sail?: [tile: number, angle: number];
    detail?: [tile: number, strength: number, z: number, w: number][];
    selector?: number[];
    albedo?: number[];
    fresnel?: number[];
}
export interface Finishes<Map> {
    sets: ((Finish & {
        maps: Map[];
    }) | null)[];
    runs: number[][];
}
export interface SpeedEffects<Texture> extends WarpTiming {
    fast: EffectSet<Texture>[];
    warp: EffectSet<Texture>[];
}
export declare function skinEffects(skin: Skin): readonly EffectDraws<ImageBitmap>[];
export declare function recessShading(occlusion: Skin['occlusion'], vertices: number, tallest: number): ImageBitmap | null;
export interface Skin {
    sets: (ImageBitmap | null)[];
    surfaces: (ImageBitmap | null)[];
    normals: (ImageBitmap | null)[];
    colors: SkinColors;
    areaRuns: number[][] | null;
    areaLooks?: AreaLooks | null;
    noise?: {
        dust: ImageBitmap | null;
        heat: ImageBitmap | null;
    };
    finishes: Finishes<ImageBitmap> | null;
    spins: SpinEntry | null;
    moves: MoveEntry | null;
    engines: number[][];
    boosters: Boosters<ImageBitmap> | null;
    lights: Light[];
    lightTones: number[][] | null;
    lightSizes: number[] | null;
    cones: Cone[];
    spotlights: SpotlightSet<ImageBitmap>[];
    decals: {
        atlas: ImageBitmap;
        items: SkinDecal[];
        surface: ImageBitmap | null;
        repeats: number[];
    } | null;
    banners?: Banners<ImageBitmap> | null;
    planes: PlaneSet<ImageBitmap>[];
    planeTints: number[][];
    haze: number[][];
    hazeTints: number[][];
    glows: GlowSet<ImageBitmap>[];
    glowTints: number[][];
    effects: EffectSet<ImageBitmap>[];
    smartLights: EffectDraws<ImageBitmap> | null;
    warpLights: EffectSet<ImageBitmap>[] | null;
    speed: SpeedEffects<ImageBitmap> | null;
    flight: Flight | null;
    fog: FogDraw<ImageBitmap>[];
    warpFog: FogDraw<ImageBitmap>[] | null;
    flames: Particles<ImageBitmap>;
    warpFlames: Particles<ImageBitmap> | null;
    emitters: EmitterSet<ImageBitmap>;
    warpEmitters: EmitterSet<ImageBitmap> | null;
    siege: SiegeLook | null;
    events: Record<ParticleEvent, EmitterSet<ImageBitmap>>;
    pointLights: unknown;
    pointCones: unknown;
    spotLights: unknown;
    planeLights: unknown;
    riderLamps: unknown;
    lightInners: LightInners | undefined;
    lightWaves: LightWaves | undefined;
    riderLampInners: unknown;
    spotCones: unknown;
    riderLampCones: unknown;
    occlusion: {
        map: ImageBitmap;
        vertices: number;
    } | null;
    pattern: PatternLayer<ImageBitmap>[];
    design?: DesignLook | null;
    opaques: PlacedTurrets[];
    omitted: SkinDetail;
}
export interface SkinDetail {
    siege: boolean;
    bends: boolean;
}
export declare const PARTICLE_EVENTS: {
    readonly siege: "emittersOnSiege";
    readonly siegeExit: "emittersOnSiegeExit";
    readonly warpExit: "emittersOnWarpExit";
};
export type ParticleEvent = keyof typeof PARTICLE_EVENTS;
interface WaveTable {
    signals?: unknown;
    looks?: Record<string, Record<string, LightWaves>>;
}
export interface SiegeLook {
    effects: EffectSet<ImageBitmap>[] | null;
    fog: FogDraw<ImageBitmap>[] | null;
    flames: Particles<ImageBitmap> | null;
    emitters: EmitterSet<ImageBitmap> | null;
    pointLights: unknown;
    pointCones: unknown;
    spotLights: unknown;
    riderLamps: unknown;
    lightInners: LightInners | undefined;
    lightWaves: LightWaves | undefined;
    riderLampInners: unknown;
    spotCones: unknown;
    riderLampCones: unknown;
}
export declare function hasDirtMap(source: SkinSource, typeId: number): Promise<boolean>;
export declare function logosOf(source: SkinSource, typeId: number): Promise<import("./banners.ts").LogoKinds>;
export declare function hasSiegeLook(source: SkinSource, typeId: number): Promise<boolean>;
export interface BodyPaint {
    parts?: Record<string, (string | null)[]>;
    normals?: Record<string, string>;
    surfaces?: Record<string, string>;
    looks?: Record<string, Record<string, unknown>>;
    hulls?: Record<string, (number[] | null)[]>;
    hullMaterials?: Record<string, (SkinMaterial | null)[]>;
}
export type BodyLook = Record<string, Record<string, unknown>> & {
    paints?: Record<string, BodyPaint>;
};
export interface SkinIndex {
    bodyPaints?: Record<string, BodyPaint>;
    shapes?: Record<string, number[]>;
    cloakStarts?: Record<string, number[]>;
    flight?: Record<string, unknown>;
    effectsInSiege?: Record<string, string>;
    pointLightsInSiege?: Record<string, Record<string, unknown>>;
    pointConesInSiege?: Record<string, Record<string, unknown>>;
    spotLightsInSiege?: Record<string, Record<string, unknown>>;
    spotConesInSiege?: Record<string, Record<string, unknown>>;
    lightInners?: Record<string, Record<string, LightInners>>;
    lightInnersInSiege?: Record<string, Record<string, LightInners>>;
    lightWaves?: WaveTable;
    lightWavesInSiege?: WaveTable;
    fogInSiege?: Record<string, Record<string, unknown>>;
    flamesInSiege?: Record<string, Record<string, unknown>>;
    emittersInSiege?: Record<string, Record<string, unknown>>;
    emittersOnSiege?: Record<string, Record<string, unknown>>;
    emittersOnSiegeExit?: Record<string, Record<string, unknown>>;
    emittersShownInSiege?: Record<string, Record<string, unknown>>;
    emittersShownInWarp?: Record<string, Record<string, unknown>>;
    emittersOnWarpExit?: Record<string, Record<string, unknown>>;
    types: Record<string, [hull: string, faction: string]>;
    hulls: Record<string, (string | null)[]>;
    engines?: Record<string, number[][]>;
    boosters?: Record<string, unknown>;
    boosterLooks?: unknown;
    lights?: Record<string, Light[]>;
    lightTones?: Record<string, number[][]>;
    lightSizes?: Record<string, number[]>;
    cones?: Record<string, Cone[]>;
    normals?: Record<string, string>;
    surfaces?: Record<string, string>;
    areas?: Record<string, number[][]>;
    areaLooks?: Record<string, unknown>;
    noise?: {
        dust?: string;
        heat?: string;
    };
    finishes?: Record<string, Finishes<string>>;
    spins?: Record<string, SpinEntry>;
    moves?: Record<string, MoveEntry>;
    stances?: Record<string, string>;
    warps?: Record<string, string>;
    siege?: Record<string, string>;
    decals?: Record<string, {
        file: string;
        items: SkinDecal[];
    }>;
    decalSurfaces?: Record<string, {
        file: string;
        repeats: number[];
    }>;
    bannerLook?: unknown;
    banners?: Record<string, Record<string, unknown>>;
    planes?: Record<string, PlaneSet<string>[]>;
    planeTints?: Record<string, number[][]>;
    haze?: Record<string, number[][]>;
    hazeTints?: Record<string, number[][]>;
    glows?: Record<string, GlowSet<string>[]>;
    glowTints?: Record<string, number[][]>;
    effectSets?: Record<string, string>;
    hullEffects?: Record<string, string>;
    riderSets?: Record<string, string>;
    moreEffects?: Record<string, string>;
    smartLightsInWarp?: Record<string, string>;
    effectsInWarp?: Record<string, string>;
    spotlights?: Record<string, string>;
    lookLights?: Record<string, string>;
    moreLights?: Record<string, string>;
    pointLights?: Record<string, Record<string, unknown>>;
    pointCones?: Record<string, Record<string, unknown>>;
    spotLights?: Record<string, Record<string, unknown>>;
    spotCones?: Record<string, Record<string, unknown>>;
    planeLights?: Record<string, Record<string, unknown>>;
    smartLights?: Record<string, Record<string, unknown>>;
    fog?: Record<string, Record<string, unknown>>;
    fogInWarp?: Record<string, Record<string, unknown>>;
    flames?: Record<string, Record<string, unknown>>;
    flamesInWarp?: Record<string, Record<string, unknown>>;
    emitters?: Record<string, Record<string, unknown>>;
    emittersInWarp?: Record<string, Record<string, unknown>>;
    emittersFired?: Record<string, Record<string, unknown>>;
    occlusion?: Record<string, {
        file?: unknown;
        vertices?: unknown;
    }>;
    factions: Record<string, SkinColors>;
    turrets?: Record<string, string>;
    turretIndex?: string;
    subsystems?: Subsystems;
    opaqueParts?: Record<string, Record<string, string>>;
    paints?: string;
    designs?: string;
    blockedMaterials?: Record<string, Record<string, number>>;
}
export interface SkinSource {
    base: string;
    root?: SkinSource;
    index(): Promise<SkinIndex | null>;
    hold(): () => void;
}
export declare function skinSource(base: string): SkinSource;
export type IdlePose = Pick<Skin, 'spins' | 'moves' | 'lights' | 'engines' | 'cones'>;
export declare function loadIdlePose(source: SkinSource, typeId: number): Promise<IdlePose | null>;
type ClipFolder = 'stances' | 'warps' | 'siege';
export declare const hasClips: (source: SkinSource, typeId: number, folder: ClipFolder) => Promise<boolean>;
export declare function loadClips(source: SkinSource, typeId: number, signal: AbortSignal, folder?: ClipFolder): Promise<StanceEntry | null>;
export declare const loadStances: (source: SkinSource, typeId: number, signal: AbortSignal) => Promise<StanceEntry | null>;
export declare function loadSkin(source: SkinSource, typeId: number, partCount: number, signal: AbortSignal, particles?: boolean, paint?: Paint | null, detail?: SkinDetail): Promise<Skin | null>;
export {};

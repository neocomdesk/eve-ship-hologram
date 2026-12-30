import type { ShipSet } from './ships.js';
import type { Logos } from './banners.js';
import { type Files } from './load.js';
import type { ActiveModules, Arms } from './modules.js';
import type { ActiveModule } from './moduleLooks.js';
import { type IdlePose, type Skin } from './skin.js';
import { type SkinTransition } from './skinSwitch.js';
import { type StanceEntry } from './stances.js';
import type { SunPosition } from './sun.js';
import type { PlacedTurrets } from './turretLoad.js';
import type { HighSlots } from './turrets.js';
export interface BodyLoaders {
    pose?: Promise<IdlePose | null>;
    stances?: Promise<StanceEntry | null>;
    warps?: Promise<StanceEntry | null>;
    sieges?: Promise<StanceEntry | null>;
    turrets?: (slots: HighSlots, subsystems: ReadonlyArray<number>) => Promise<PlacedTurrets[]>;
    modules?: (ids: ReadonlyArray<number>) => Promise<ActiveModule[]>;
}
export interface ShowOptions extends BodyLoaders {
    signal: AbortSignal;
    controls?: HTMLElement | null;
    glide?: boolean;
    onLost?: () => void;
    compact?: boolean;
    stance?: string;
    warp?: boolean;
    siege?: boolean;
    highSlots?: HighSlots;
    subsystems?: ReadonlyArray<number>;
    transparent?: boolean;
    padding?: number;
    sun?: SunPosition | null;
    dirt?: number | null;
    skinTransition?: SkinTransition;
    active?: ActiveModules;
    arms?: (file: string) => Promise<Arms | null>;
}
export interface ShownShip {
    applySkin: (skin: Skin, animate: boolean, quiet?: boolean, sweeps?: boolean) => Promise<void> | void;
    setBody: (files: Files, loaders: BodyLoaders, skin: Skin, logos: Logos, subsystems: ReadonlyArray<number>, animate: boolean) => Promise<void>;
    setStance: (kind: string, animate: boolean) => void;
    setWarp: (warp: boolean, animate: boolean) => void;
    setSiege: (siege: boolean, animate: boolean) => void;
    setExpanded: (expanded: boolean) => void;
    setEmblems: (logos: Logos) => void;
    setHighSlots: (slots: HighSlots) => void;
    setSubsystems: (subsystems: ReadonlyArray<number>) => void;
    setActive: (active: ActiveModules, animate: boolean) => void;
    setBackground: (faces: ImageBitmap[] | null, transparent: boolean, fade: boolean) => void;
    setPadding: (padding: number) => void;
    setSun: (sun: SunPosition | null) => void;
    setDirt: (level: number | null) => void;
    capture: () => Promise<Blob>;
    partCount: number;
}
export declare function canvasSize(width: number, height: number, supersample?: number): [number, number];
export declare function skipsFrame(lite: boolean, busy: boolean, now: number, drawnAt: number): boolean;
interface PosedScene {
    readonly skinned: boolean;
    setPose(idle: IdlePose): number;
}
export declare function poseBeforeSkin(pose: Promise<IdlePose | null>, signal: AbortSignal, scene: PosedScene, posed: (reach: number) => void): Promise<void>;
export declare function showShip(canvas: HTMLCanvasElement, hologram: ShipSet, typeId: number, { signal, controls, glide, onLost, compact, pose, stances, stance: firstStance, warps, warp: firstWarp, sieges, siege: firstSiege, highSlots, subsystems, transparent, padding, sun: firstSun, dirt: firstDirt, skinTransition, turrets, active, arms, modules, }: ShowOptions): Promise<ShownShip>;
export {};

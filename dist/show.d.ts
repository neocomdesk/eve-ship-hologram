import type { ShipSet } from './ships.js';
import type { Logos } from './banners.js';
import type { ActiveModules, Arms } from './modules.js';
import type { ActiveModule } from './moduleLooks.js';
import { type IdlePose, type Skin } from './skin.js';
import { type SkinTransition } from './skinSwitch.js';
import { type StanceEntry } from './stances.js';
import type { SunPosition } from './sun.js';
import type { PlacedTurrets } from './turretLoad.js';
import type { HighSlots } from './turrets.js';
export interface ShowOptions {
    signal: AbortSignal;
    controls?: HTMLElement | null;
    glide?: boolean;
    onLost?: () => void;
    compact?: boolean;
    pose?: Promise<IdlePose | null>;
    stances?: Promise<StanceEntry | null>;
    stance?: string;
    warps?: Promise<StanceEntry | null>;
    warp?: boolean;
    sieges?: Promise<StanceEntry | null>;
    siege?: boolean;
    highSlots?: HighSlots;
    subsystems?: ReadonlyArray<number>;
    transparent?: boolean;
    padding?: number;
    sun?: SunPosition | null;
    dirt?: number | null;
    skinTransition?: SkinTransition;
    turrets?: (slots: HighSlots, subsystems: ReadonlyArray<number>) => Promise<PlacedTurrets[]>;
    active?: ActiveModules;
    animateActive?: boolean;
    arms?: (file: string) => Promise<Arms | null>;
    modules?: (ids: ReadonlyArray<number>) => Promise<ActiveModule[]>;
}
export interface ShownShip {
    applySkin: (skin: Skin, animate: boolean, quiet?: boolean, sweeps?: boolean) => Promise<void> | void;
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
export declare function showShip(canvas: HTMLCanvasElement, hologram: ShipSet, typeId: number, { signal, controls, glide, onLost, compact, pose, stances, stance, warps, warp, sieges, siege, highSlots, subsystems, transparent, padding, sun, dirt, skinTransition, turrets, active, animateActive, arms, modules, }: ShowOptions): Promise<ShownShip>;
export {};

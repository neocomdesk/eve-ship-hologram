import { type Emblems } from './banners.js';
import { type HologramUrls } from './ships.js';
import { type DesignReport, type SkinDesign } from './designs.js';
import { type SkinChoice } from './paints.js';
import { type ActiveModules, type ModuleFit, type ModuleGroup } from './modules.js';
export type { HologramUrls } from './ships.js';
export type { Emblems } from './banners.js';
export type { SkinChoice } from './paints.js';
export type { DesignGap, DesignPattern, DesignRefusal, DesignReport, PatternBlend, SkinDesign, } from './designs.js';
export type { ActiveModules, ModuleFit, ModuleGroup, ModuleKind } from './modules.js';
export { STANCE_KINDS, type StanceKind } from './stances.js';
export type { SkinTransition } from './skinSwitch.js';
import type { SkinTransition } from './skinSwitch.js';
export { DIRT } from './dirt.js';
export { DEFAULT_SUN, type SunPosition } from './sun.js';
import type { SunPosition } from './sun.js';
export type Background = 'default' | 'transparent' | (string & {});
export interface ShowOptions {
    signal?: AbortSignal;
    stance?: string;
    warp?: boolean;
    siege?: boolean;
    animate?: boolean;
    compact?: boolean;
    glide?: boolean;
    controls?: HTMLElement | null;
    onLost?: () => void;
    particles?: boolean;
    highSlots?: ReadonlyArray<number | null>;
    subsystems?: ReadonlyArray<number>;
    active?: ActiveModules;
    skin?: number | null;
    design?: SkinDesign | null;
    background?: Background;
    padding?: number;
    skinTransition?: SkinTransition;
    emblems?: Emblems | null;
    sun?: SunPosition | null;
    dirt?: number | null;
}
export interface ShipView {
    setStance(stance: string, animate?: boolean): void;
    setWarp(warp: boolean, animate?: boolean): void;
    setSiege(siege: boolean, animate?: boolean): void;
    setExpanded(expanded: boolean): void;
    setHighSlots(slots: ReadonlyArray<number | null>): void;
    setSubsystems(subsystems: ReadonlyArray<number>): void;
    setActive(active: ActiveModules, animate?: boolean): void;
    setSkin(materialSetId: number | null): Promise<void>;
    setDesign(design: SkinDesign | null, animate?: boolean): Promise<DesignReport | null>;
    designReport(): Promise<DesignReport | null>;
    setEmblems(emblems: Emblems | null): Promise<void>;
    setBackground(background: Background): Promise<void>;
    setPadding(padding: number): void;
    setSun(sun: SunPosition | null): void;
    setDirt(level: number | null): void;
    capture(): Promise<Blob>;
}
export interface Hologram {
    hasShip(typeId: number): Promise<boolean>;
    hasWarp(typeId: number): Promise<boolean>;
    hasWarpClip(typeId: number): Promise<boolean>;
    hasSiege(typeId: number): Promise<boolean>;
    hasDirt(typeId: number): Promise<boolean>;
    skinsFor(typeId: number): Promise<SkinChoice[]>;
    modulesFor(typeId: number, fit: ModuleFit): Promise<ModuleGroup[]>;
    show(canvas: HTMLCanvasElement, typeId: number, options?: ShowOptions): Promise<ShipView>;
}
export declare function createHologram(urls: HologramUrls): Hologram;

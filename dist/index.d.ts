import { type HologramUrls } from './ships.js';
export type { HologramUrls } from './ships.js';
export { STANCE_KINDS, type StanceKind } from './stances.js';
export interface ShowOptions {
    signal?: AbortSignal;
    stance?: string;
    animate?: boolean;
    compact?: boolean;
    glide?: boolean;
    controls?: HTMLElement | null;
    onLost?: () => void;
    particles?: boolean;
}
export interface ShipView {
    setStance(stance: string, animate?: boolean): void;
    setExpanded(expanded: boolean): void;
}
export interface Hologram {
    hasShip(typeId: number): Promise<boolean>;
    show(canvas: HTMLCanvasElement, typeId: number, options?: ShowOptions): Promise<ShipView>;
}
export declare function createHologram(urls: HologramUrls): Hologram;

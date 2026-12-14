import { showShip } from './show.ts';
import { fetchShipIndex, folders, readHologram, type HologramUrls, type ShipSet } from './ships.ts';
import { hasClips, loadClips, loadIdlePose, loadSkin, skinSource } from './skin.ts';
import { turretLoader } from './turretLoad.ts';

export type { HologramUrls } from './ships.ts';
export { STANCE_KINDS, type StanceKind } from './stances.ts';

export interface ShowOptions {
  signal?: AbortSignal;
  stance?: string;
  warp?: boolean;
  animate?: boolean;
  compact?: boolean;
  glide?: boolean;
  controls?: HTMLElement | null;
  onLost?: () => void;
  particles?: boolean;
  highSlots?: ReadonlyArray<number | null>;
}

export interface ShipView {
  setStance(stance: string, animate?: boolean): void;
  setWarp(warp: boolean, animate?: boolean): void;
  setExpanded(expanded: boolean): void;
  setHighSlots(slots: ReadonlyArray<number | null>): void;
}

export interface Hologram {
  hasShip(typeId: number): Promise<boolean>;
  hasWarp(typeId: number): Promise<boolean>;
  show(canvas: HTMLCanvasElement, typeId: number, options?: ShowOptions): Promise<ShipView>;
}

export function createHologram(urls: HologramUrls): Hologram {
  const resolved = folders(urls);
  const base = resolved.baseUrl;
  const skins = skinSource(base);
  let ships: Promise<ShipSet> | null = null;
  const loadShips = () =>
    (ships ??= fetchShipIndex(base).then(
      (index) => readHologram(index, resolved),
      (error: unknown) => {
        ships = null;
        throw error;
      }
    ));
  return {
    async hasShip(typeId) {
      return (await loadShips()).ship(typeId) !== undefined;
    },
    hasWarp: (typeId) => hasClips(skins, typeId, 'warps').catch(() => false),
    async show(canvas, typeId, options = {}) {
      const {
        signal = new AbortController().signal,
        animate = true,
        particles = true,
        ...rest
      } = options;
      const shown = await showShip(canvas, await loadShips(), typeId, {
        ...rest,
        signal,
        pose: loadIdlePose(skins, typeId).catch(() => null),
        stances: loadClips(skins, typeId, signal).catch(() => null),
        warps: loadClips(skins, typeId, signal, 'warps').catch(() => null),
        turrets: turretLoader(skins, typeId, signal),
      });
      void loadSkin(skins, typeId, shown.partCount, signal, particles).then(
        (skin) => {
          if (skin) shown.applySkin(skin, animate);
        },
        () => undefined
      );
      return {
        setStance: (stance, animateIt = animate) => shown.setStance(stance, animateIt),
        setWarp: (warp, animateIt = animate) => shown.setWarp(warp, animateIt),
        setExpanded: (expanded) => shown.setExpanded(expanded),
        setHighSlots: (slots) => shown.setHighSlots(slots),
      };
    },
  };
}

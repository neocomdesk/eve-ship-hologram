import { showShip } from './show.ts';
import { fetchShipIndex, readHologram, type HologramUrls, type ShipSet } from './ships.ts';
import { loadIdlePose, loadSkin, loadStances, skinSource } from './skin.ts';

export { shipFiles, type HologramUrls, type ShipIndex } from './ships.ts';
export { STANCE_KINDS, type StanceKind } from './stances.ts';

export interface ShowOptions {
  signal?: AbortSignal;
  stance?: string;
  animate?: boolean;
  compact?: boolean;
  glide?: boolean;
  controls?: HTMLElement | null;
  onLost?: () => void;
}

export interface ShipView {
  setStance(stance: string, animate?: boolean): void;
}

export interface Hologram {
  hasShip(typeId: number): Promise<boolean>;
  show(canvas: HTMLCanvasElement, typeId: number, options?: ShowOptions): Promise<ShipView>;
}

const folder = (url: string) => (url.endsWith('/') ? url : `${url}/`);

export function createHologram(urls: HologramUrls): Hologram {
  const base = folder(urls.baseUrl);
  const resolved = { baseUrl: base, backdropUrl: folder(urls.backdropUrl ?? `${base}backdrop/`) };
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
    async show(canvas, typeId, options = {}) {
      const { signal = new AbortController().signal, animate = true, ...rest } = options;
      const shown = await showShip(canvas, await loadShips(), typeId, {
        ...rest,
        signal,
        pose: loadIdlePose(skins, typeId).catch(() => null),
        stances: loadStances(skins, typeId, signal).catch(() => null),
      });
      void loadSkin(skins, typeId, shown.partCount, signal).then(
        (skin) => {
          if (skin) shown.applySkin(skin, animate);
        },
        () => undefined
      );
      return { setStance: (stance, animateIt = animate) => shown.setStance(stance, animateIt) };
    },
  };
}

import { loadLogos, type Emblems } from './banners.ts';
import { loadFaces } from './load.ts';
import { showShip, type ShownShip } from './show.ts';
import { fetchShipIndex, folders, readHologram, type HologramUrls, type ShipSet } from './ships.ts';
import { paintSource, type SkinChoice } from './paints.ts';
import { hasClips, hasDirtMap, hasSiegeLook, loadClips, loadIdlePose, loadSkin, skinBitmaps, skinSource } from './skin.ts';
import {
  armsLoader,
  moduleGroups,
  type ActiveModules,
  type ModuleFit,
  type ModuleGroup,
} from './modules.ts';
import { moduleLoader } from './moduleLooks.ts';
import { turretLoader } from './turretLoad.ts';

export type { HologramUrls } from './ships.ts';
export type { Emblems } from './banners.ts';
export type { SkinChoice } from './paints.ts';
export type { ActiveModules, ModuleFit, ModuleGroup, ModuleKind } from './modules.ts';
export { STANCE_KINDS, type StanceKind } from './stances.ts';

export type { SkinTransition } from './skinSwitch.ts';
import type { SkinTransition } from './skinSwitch.ts';
export { DIRT } from './dirt.ts';
export { DEFAULT_SUN, type SunPosition } from './sun.ts';
import type { SunPosition } from './sun.ts';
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

export function createHologram(urls: HologramUrls): Hologram {
  const resolved = folders(urls);
  const base = resolved.baseUrl;
  const skins = skinSource(base);
  const paints = paintSource(skins);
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
    async hasWarp(typeId) {
      return (await loadShips()).ship(typeId) !== undefined;
    },
    hasWarpClip: (typeId) => hasClips(skins, typeId, 'warps').catch(() => false),
    hasDirt: (typeId) => hasDirtMap(skins, typeId).catch(() => false),
    hasSiege: (typeId) =>
      Promise.all([hasClips(skins, typeId, 'siege'), hasSiegeLook(skins, typeId)]).then(
        (found) => found.includes(true),
        () => false
      ),
    skinsFor: (typeId) => paints.choices(typeId).catch(() => []),
    modulesFor: (typeId, fit) => moduleGroups(skins, typeId, fit).catch(() => []),
    async show(canvas, typeId, options = {}) {
      const {
        signal = new AbortController().signal,
        animate = true,
        particles = true,
        skin,
        background = 'default',
        emblems,
        ...rest
      } = options;
      const release = skins.hold();
      let set: ShipSet;
      let shown: ShownShip;
      try {
        set = await loadShips();
        shown = await showShip(canvas, set, typeId, {
          ...rest,
          transparent: background !== 'default',
          signal,
          pose: loadIdlePose(skins, typeId).catch(() => null),
          stances: loadClips(skins, typeId, signal).catch(() => null),
          warps: loadClips(skins, typeId, signal, 'warps').catch(() => null),
          sieges: loadClips(skins, typeId, signal, 'siege').catch(() => null),
          turrets: turretLoader(skins, typeId, signal),
          arms: armsLoader(skins.base, signal),
          modules: moduleLoader(skins, typeId, signal),
          animateActive: animate,
        });
      } finally {
        release();
      }
      const detail = { siege: !rest.compact || rest.siege === true, bends: !rest.compact };
      let omitted = { siege: false, bends: false };
      let chosen = skin;
      let latest: Promise<void> = Promise.resolve();
      let wearing = new AbortController();
      signal.addEventListener('abort', () => wearing.abort(), { once: true });
      const wear = (materialSetId: number | null | undefined, quiet = false): Promise<void> => {
        chosen = materialSetId;
        wearing.abort();
        const request = (wearing = new AbortController());
        const loading = request.signal;
        const paint =
          materialSetId == null
            ? Promise.resolve(null)
            : paints.paint(typeId, materialSetId, loading).catch(() => null);
        return paint
          .then((worn) =>
            loadSkin(skins, typeId, shown.partCount, loading, particles, worn, { ...detail })
          )
          .then(
            (loaded) => {
              if (!loaded) return;
              if (request.signal.aborted) {
                for (const bitmap of skinBitmaps(loaded)) bitmap?.close();
                return;
              }
              omitted = loaded.omitted;
              return shown.applySkin(loaded, animate, quiet);
            },
            () => undefined
          );
      };
      latest = wear(skin);
      const load = (more: Partial<typeof detail>) => {
        Object.assign(detail, more);
        const awaited = latest;
        void awaited.then(() => {
          if (awaited !== latest || signal.aborted) return;
          if ((detail.siege && omitted.siege) || (detail.bends && omitted.bends))
            latest = wear(chosen, true);
        });
      };
      let logos = new AbortController();
      signal.addEventListener('abort', () => logos.abort(), { once: true });
      const emblazon = async (next: Emblems | null) => {
        logos.abort();
        const request = (logos = new AbortController());
        const loaded = await loadLogos(next ?? {}, request.signal);
        if (request.signal.aborted) {
          for (const logo of loaded) logo?.close();
          return;
        }
        shown.setEmblems(loaded);
      };
      if (emblems) void emblazon(emblems);
      let backing = new AbortController();
      signal.addEventListener('abort', () => backing.abort(), { once: true });
      const back = async (next: Background, fade: boolean) => {
        backing.abort();
        const request = (backing = new AbortController());
        if (next === 'default' || next === 'transparent') {
          shown.setBackground(null, next === 'transparent', fade);
          return;
        }
        const faces = await loadFaces(set.backdrop.sky(next), request.signal).catch(() => null);
        if (request.signal.aborted) {
          for (const bitmap of faces ?? []) bitmap.close();
          return;
        }
        shown.setBackground(faces, false, fade);
      };
      if (background !== 'default' && background !== 'transparent') void back(background, animate);
      return {
        setStance: (stance, animateIt = animate) => shown.setStance(stance, animateIt),
        setWarp: (warp, animateIt = animate) => shown.setWarp(warp, animateIt),
        setSiege: (siege, animateIt = animate) => {
          if (siege) load({ siege: true });
          shown.setSiege(siege, animateIt);
        },
        setExpanded: (expanded) => {
          if (expanded) load({ siege: true, bends: true });
          shown.setExpanded(expanded);
        },
        setHighSlots: (slots) => shown.setHighSlots(slots),
        setSubsystems: (ids) => shown.setSubsystems(ids),
        setActive: (active, animateIt = animate) => shown.setActive(active, animateIt),
        setSkin: (materialSetId) =>
          signal.aborted ? Promise.resolve() : (latest = wear(materialSetId)),
        setEmblems: (next) => (signal.aborted ? Promise.resolve() : emblazon(next)),
        setBackground: (next) => (signal.aborted ? Promise.resolve() : back(next, animate)),
        setPadding: (padding) => shown.setPadding(padding),
        setSun: (sun) => shown.setSun(sun),
        setDirt: (level) => shown.setDirt(level),
        capture: () => shown.capture(),
      };
    },
  };
}

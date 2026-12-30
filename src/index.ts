import { loadLogos, logoKinds, type Emblems, type LogoKinds } from './banners.ts';
import { loadFaces } from './load.ts';
import { showShip, type ShownShip } from './show.ts';
import { fetchShipIndex, folders, readHologram, type HologramUrls, type ShipSet } from './ships.ts';
import {
  DesignRefused,
  designReport,
  designSource,
  type DesignRefusal,
  type DesignReport,
  type SkinDesign,
} from './designs.ts';
import { paintSource, type Paint, type SkinChoice } from './paints.ts';
import {
  hasClips,
  hasDirtMap,
  logosOf,
  hasSiegeLook,
  loadClips,
  loadIdlePose,
  loadSkin,
  skinBitmaps,
  skinSource,
  type Skin,
} from './skin.ts';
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
export type { Emblems, LogoKinds } from './banners.ts';
export type { SkinChoice } from './paints.ts';
export type {
  DesignGap,
  DesignPattern,
  DesignRefusal,
  DesignReport,
  PatternBlend,
  SkinDesign,
} from './designs.ts';
export type { ActiveModules, MissileSpeeds, ModuleFit, ModuleGroup, ModuleKind } from './modules.ts';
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
  logosFor(typeId: number): Promise<LogoKinds>;
  skinsFor(typeId: number): Promise<SkinChoice[]>;
  modulesFor(typeId: number, fit: ModuleFit): Promise<ModuleGroup[]>;
  show(canvas: HTMLCanvasElement, typeId: number, options?: ShowOptions): Promise<ShipView>;
}

export function createHologram(urls: HologramUrls): Hologram {
  const resolved = folders(urls);
  const base = resolved.baseUrl;
  const skins = skinSource(base);
  const paints = paintSource(skins);
  const designs = designSource(skins);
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
    logosFor: (typeId) => logosOf(skins, typeId).catch(() => logoKinds(null)),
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
        skin = null,
        design = null,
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
        });
      } finally {
        release();
      }
      const detail = { siege: !rest.compact || rest.siege === true, bends: !rest.compact };
      let omitted = { siege: false, bends: false };
      type Choice = Pick<ShowOptions, 'skin' | 'design'>;
      const paintOf = ({ skin, design }: Choice, loading: AbortSignal) => {
        if (design != null) return designs.paint(typeId, design);
        return skin == null ? Promise.resolve(null) : paints.paint(typeId, skin, loading);
      };
      let chosen: Choice = { skin, design };
      let painted: { choice: Choice; paint: Paint | null } | null = null;
      let latest: Promise<DesignReport | null> = Promise.resolve(null);
      let wearing = new AbortController();
      signal.addEventListener('abort', () => wearing.abort(), { once: true });
      const wear = (
        choice: Choice,
        animateIt = animate,
        standing: { report: DesignReport | null } | null = null
      ) => {
        chosen = choice;
        wearing.abort();
        const request = (wearing = new AbortController());
        const loading = request.signal;
        let refusal: DesignRefusal | null = null;
        const report = (worn: Skin | null) =>
          choice.design == null || loading.aborted
            ? null
            : designReport(worn?.design ?? null, refusal);
        const paint =
          painted?.choice === choice ? Promise.resolve(painted.paint) : paintOf(choice, loading);
        return paint
          .then((found) => {
            painted = { choice, paint: found };
            return found;
          })
          .catch((error: unknown) => {
            if (choice.design != null)
              refusal = error instanceof DesignRefused ? error.reason : 'unavailable';
            return null;
          })
          .then((worn) =>
            loadSkin(skins, typeId, shown.partCount, loading, particles, worn, { ...detail })
          )
          .then(
            async (loaded) => {
              if (!loaded) return report(null);
              if (loading.aborted) {
                for (const bitmap of skinBitmaps(loaded)) bitmap?.close();
                return null;
              }
              omitted = loaded.omitted;
              await shown.applySkin(loaded, animate, standing !== null, animateIt);
              return report(loaded);
            },
            () => {
              if (standing) return standing.report;
              refusal = 'unavailable';
              return report(null);
            }
          );
      };
      latest = wear(chosen);
      const load = (more: Partial<typeof detail>) => {
        Object.assign(detail, more);
        const awaited = latest;
        void awaited.then((report) => {
          if (awaited !== latest || signal.aborted) return;
          if ((detail.siege && omitted.siege) || (detail.bends && omitted.bends))
            latest = wear(chosen, animate, { report });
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
        if (next === 'default') {
          shown.setBackground(null, false, fade);
          return;
        }
        const clear = next === 'transparent';
        const files = clear ? set.backdrop.studio : set.backdrop.sky(next);
        const faces = await loadFaces(files, request.signal).catch(() => null);
        if (request.signal.aborted) {
          for (const bitmap of faces ?? []) bitmap.close();
          return;
        }
        shown.setBackground(faces, clear, fade);
      };
      if (background !== 'default') void back(background, animate);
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
        setSkin: async (materialSetId) => {
          if (!signal.aborted) await (latest = wear({ skin: materialSetId }));
        },
        setDesign: (next, animateIt = animate) =>
          signal.aborted ? Promise.resolve(null) : (latest = wear({ design: next }, animateIt)),
        designReport: () => latest,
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

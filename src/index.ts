import { loadLogos, logoKinds, type Emblems, type LogoKinds } from './banners.ts';
import { bodySource, type Body } from './bodies.ts';
import { closeFiles, loadFaces, loadFiles } from './load.ts';
import { createQuality } from './quality.ts';
import { showShip, type BodyLoaders, type ShownShip } from './show.ts';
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
  still?: boolean;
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
  setSubsystems(subsystems: ReadonlyArray<number>): Promise<void>;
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

function childOf(signal: AbortSignal) {
  const child = new AbortController();
  if (signal.aborted) child.abort();
  signal.addEventListener('abort', () => child.abort(), { once: true, signal: child.signal });
  return child;
}

export function createHologram(urls: HologramUrls): Hologram {
  const resolved = folders(urls);
  const base = resolved.baseUrl;
  const skins = skinSource(base);
  const paints = paintSource(skins);
  const designs = designSource(skins);
  const bodyOf = bodySource(skins);
  const quality = createQuality();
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
    modulesFor: async (typeId, fit) => {
      try {
        const body = await bodyOf(await loadShips(), typeId, fit.subsystems ?? []);
        return await moduleGroups(body.skins, typeId, fit);
      } catch {
        return [];
      }
    },
    async show(canvas, typeId, options = {}) {
      const {
        signal = new AbortController().signal,
        animate = true,
        particles = true,
        skin = null,
        design = null,
        background = 'default',
        emblems,
        subsystems = [],
        ...rest
      } = options;
      const loadersOf = ({ skins: source }: Body, loading: AbortSignal): BodyLoaders => ({
        pose: loadIdlePose(source, typeId).catch(() => null),
        stances: loadClips(source, typeId, loading).catch(() => null),
        warps: loadClips(source, typeId, loading, 'warps').catch(() => null),
        sieges: loadClips(source, typeId, loading, 'siege').catch(() => null),
        turrets: turretLoader(source, typeId, loading),
        modules: moduleLoader(source, typeId, loading),
      });
      const release = skins.hold();
      let set: ShipSet;
      let shown: ShownShip;
      let body: Body;
      let wanted: Body;
      let standing = childOf(signal);
      try {
        set = await loadShips();
        wanted = body = await bodyOf(set, typeId, subsystems);
        const draw = () =>
          showShip(canvas, body.ships, typeId, {
            ...rest,
            quality,
            transparent: background !== 'default',
            signal,
            arms: armsLoader(skins.base, signal),
            ...loadersOf(body, standing.signal),
          });
        shown = await draw().catch(async (error: unknown) => {
          if (body.name === null || signal.aborted) throw error;
          standing.abort();
          standing = childOf(signal);
          wanted = body = await bodyOf(set, typeId, []);
          return draw();
        });
      } finally {
        release();
      }
      const detail = { siege: !rest.compact || rest.siege === true, bends: !rest.compact };
      let omitted = { siege: false, bends: false };
      type Choice = Pick<ShowOptions, 'skin' | 'design'>;
      const paintOf = ({ skin, design }: Choice, on: Body, loading: AbortSignal) => {
        if (design != null) return designs.paint(typeId, design);
        return skin == null ? Promise.resolve(null) : paints.paint(typeId, skin, loading, on.skins);
      };
      let chosen: Choice = { skin, design };
      let painted: { choice: Choice; body: Body; paint: Paint | null } | null = null;
      let worn = emblems ?? null;
      let fitting = 0;
      let drawing: Promise<void> = Promise.resolve();
      let latest: Promise<DesignReport | null> = Promise.resolve(null);
      let wearing = new AbortController();
      signal.addEventListener('abort', () => wearing.abort(), { once: true });
      const wear = (
        choice: Choice,
        animateIt = animate,
        kept: { report: DesignReport | null } | null = null
      ) => {
        chosen = choice;
        wearing.abort();
        const request = (wearing = new AbortController());
        const loading = request.signal;
        const target = wanted;
        const files =
          target === body ? null : loadFiles(target.ships, typeId, loading, false);
        let used = false;
        let refusal: DesignRefusal | null = null;
        const report = (worn: Skin | null) =>
          choice.design == null || loading.aborted
            ? null
            : designReport(worn?.design ?? null, refusal);
        const paint =
          painted?.choice === choice && painted.body === target
            ? Promise.resolve(painted.paint)
            : paintOf(choice, target, loading);
        return paint
          .then((found) => {
            painted = { choice, body: target, paint: found };
            return found;
          })
          .catch((error: unknown) => {
            if (choice.design != null)
              refusal = error instanceof DesignRefused ? error.reason : 'unavailable';
            return null;
          })
          .then(async (worn) => {
            const parts = files ? (await files).hull.parts.length : shown.partCount;
            return loadSkin(target.skins, typeId, parts, loading, particles, worn, { ...detail });
          })
          .then(async (loaded) => {
            const drop = () => {
              for (const bitmap of loaded ? skinBitmaps(loaded) : []) bitmap?.close();
            };
            if (!files) {
              if (!loaded) return report(null);
              await drawing;
              if (loading.aborted) {
                drop();
                return null;
              }
              omitted = loaded.omitted;
              await shown.applySkin(loaded, animate, kept !== null, animateIt);
              return report(loaded);
            }
            if (!loaded) throw new Error(`${target.name ?? 'the hull'} has no skin`);
            const [next, emblazoned] = await Promise.all([files, loadLogos(worn ?? {}, loading)]);
            if (loading.aborted) {
              drop();
              for (const logo of emblazoned) logo?.close();
              return null;
            }
            omitted = loaded.omitted;
            used = true;
            body = target;
            const before = standing;
            standing = childOf(signal);
            const loaders = loadersOf(target, standing.signal);
            drawing = drawing
              .then(() => shown.setBody(next, loaders, loaded, emblazoned, animate))
              .finally(() => before.abort());
            await drawing;
            return report(loaded);
          })
          .catch(() => {
            if (!loading.aborted) wanted = body;
            if (kept) return kept.report;
            refusal = 'unavailable';
            return report(null);
          })
          .finally(() => {
            if (!used) void files?.then(closeFiles, () => undefined);
          });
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
        worn = next;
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
        setSubsystems: async (ids) => {
          const request = ++fitting;
          const next = await bodyOf(set, typeId, ids);
          if (signal.aborted || request !== fitting) return;
          if (next !== wanted) {
            wanted = next;
            latest = wear(chosen);
          }
          await latest;
        },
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

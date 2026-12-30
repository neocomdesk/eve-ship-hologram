import type { ShipSet } from './ships.ts';
import { Camera } from './camera.ts';
import type { Logos } from './banners.ts';
import { addControls } from './controls.ts';
import { closeFiles, loadFiles, type Files } from './load.ts';
import { slowFrames } from './fog.ts';
import { createScene, SCENE_SHADERS } from './scene.ts';
import { createGhost, GHOST_SHADERS, type Ghost } from './ghost.ts';
import { compileAhead } from './gl.ts';
import { trackResources } from './renew.ts';
import type { ActiveModules, Arms } from './modules.ts';
import { moduleShaders } from './moduleLayer.ts';
import type { ActiveModule } from './moduleLooks.ts';
import { sparkShaders } from './emitterShaders.ts';
import { MISSILE_SHADERS } from './missileShaders.ts';
import { STRETCH_SHADERS } from './stretchShaders.ts';
import { skinBitmaps, type IdlePose, type Skin } from './skin.ts';
import {
  layerDip,
  layerLook,
  layersDue,
  nextSkinStep,
  SWITCH_MS,
  type SkinTransition,
} from './skinSwitch.ts';
import { isStanceKind, type StanceEntry } from './stances.ts';
import type { SunPosition } from './sun.ts';
import type { PlacedTurrets } from './turretLoad.ts';
import type { HighSlots } from './turrets.ts';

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
  setBody: (
    files: Files,
    loaders: BodyLoaders,
    skin: Skin,
    logos: Logos,
    subsystems: ReadonlyArray<number>,
    animate: boolean
  ) => Promise<void>;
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

const SUPERSAMPLE = 2;
const LITE_SUPERSAMPLE = 1.5;
const LITE_FRAME_MS = 1000 / 30;
const LITE_FRAME_JITTER_MS = 4;
const LITE_SLOW_SCALE = 2 / 3;
const MAX_CANVAS = 2048;
const MAX_PIXELS = 2048 * 1280;

export function canvasSize(
  width: number,
  height: number,
  supersample = SUPERSAMPLE
): [number, number] {
  const scale = Math.min(
    supersample,
    MAX_CANVAS / Math.max(width, height, 1),
    Math.sqrt(MAX_PIXELS / Math.max(width * height, 1))
  );
  return [Math.round(width * scale), Math.round(height * scale)];
}

export function skipsFrame(lite: boolean, busy: boolean, now: number, drawnAt: number): boolean {
  return lite && !busy && now - drawnAt < LITE_FRAME_MS - LITE_FRAME_JITTER_MS;
}

interface PosedScene {
  readonly skinned: boolean;
  setPose(idle: IdlePose): number;
}

export function poseBeforeSkin(
  pose: Promise<IdlePose | null>,
  signal: AbortSignal,
  scene: PosedScene,
  posed: (reach: number) => void
): Promise<void> {
  return pose.then(
    (idle) => {
      if (idle === null || signal.aborted || scene.skinned) return;
      posed(scene.setPose(idle));
    },
    () => undefined
  );
}

export async function showShip(
  canvas: HTMLCanvasElement,
  hologram: ShipSet,
  typeId: number,
  {
    signal,
    controls = canvas,
    glide = true,
    onLost,
    compact = false,
    pose,
    stances,
    stance: firstStance,
    warps,
    warp: firstWarp = false,
    sieges,
    siege: firstSiege = false,
    highSlots,
    subsystems,
    transparent = false,
    padding = 0,
    sun: firstSun = null,
    dirt: firstDirt = null,
    skinTransition = 'blocks',
    turrets,
    active = {},
    arms,
    modules,
  }: ShowOptions
): Promise<ShownShip> {
  signal.throwIfAborted();
  const loading = loadFiles(hologram, typeId, signal);
  const dropFiles = () => void loading.then(closeFiles, () => undefined);
  const gl = canvas.getContext('webgl2', { alpha: true, depth: false, antialias: false });
  if (gl === null) {
    dropFiles();
    throw new Error('This browser has no WebGL 2');
  }
  const renew = trackResources(gl);
  const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  signal.addEventListener('abort', free, { once: true });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (!signal.aborted) onLost?.();
  });

  let ghost: Ghost;
  let files: Files;
  try {
    const compiled = compileAhead(gl, GHOST_SHADERS, signal);
    [files] = await Promise.all([loading, compiled]);
    signal.throwIfAborted();
    ghost = createGhost(gl, files, transparent);
    for (const bitmap of [...files.normalMaps, files.grid]) bitmap.close();
  } catch (error) {
    dropFiles();
    free();
    throw error;
  }
  ghost.setPadding(padding);
  let loaders: BodyLoaders = { pose, stances, warps, sieges, turrets, modules };
  let [stance, warp, siege, sun, dirt] = [firstStance, firstWarp, firstSiege, firstSun, firstDirt];
  let scene: ReturnType<typeof createScene> | null = null;
  const camera = new Camera(files.hull.radius / files.hull.size, glide);
  let frame: number | undefined;
  let last: number | undefined;
  let switching: {
    kind: 'reveal' | 'sweep';
    from: number;
    at: number;
    progress: number;
    pending: Skin | null;
    changed: boolean;
  } | null = null;
  let shownLayers: string | null = null;
  const closeSkin = (skin: Skin) => {
    for (const bitmap of skinBitmaps(skin)) bitmap?.close();
  };
  const showLayers = (skin: Skin) => {
    scene?.setLayers(skin);
    shownLayers = layerLook(skin);
    closeSkin(skin);
  };
  let alive = false;
  let animated = false;
  let expanded = false;
  let visible = true;
  let drawnAt = -Infinity;
  let busy = false;
  const lite = () => compact && !expanded;
  const slow = slowFrames();
  const render = (now: number) => {
    if (skipsFrame(lite(), busy, now, drawnAt)) {
      frame = requestAnimationFrame(render);
      return;
    }
    drawnAt = now;
    const elapsed = now - (last ?? now);
    const moving = camera.move(elapsed);
    let filling = false;
    if (switching !== null && scene !== null) {
      const progress = Math.min(1, switching.from + (now - switching.at) / SWITCH_MS);
      switching.progress = progress;
      const eased = progress * progress * (3 - 2 * progress);
      if (switching.kind === 'reveal') scene.setFill(eased);
      else {
        if (switching.pending && layersDue(progress)) {
          showLayers(switching.pending);
          switching.pending = null;
        }
        scene.setSweep(eased, layerDip(progress, switching.changed));
      }
      filling = progress < 1;
      if (!filling) switching = null;
    }
    (scene ?? ghost).draw(camera.eye, now / 1000);
    busy = moving || filling;
    const pace = lite() ? elapsed * LITE_SLOW_SCALE : elapsed;
    if (alive && !moving && !filling && scene?.foggy && slow(pace)) scene.dropFog();
    const again =
      moving || filling || (alive && visible) || (scene ?? ghost).shifting(now / 1000);
    last = again ? now : undefined;
    frame = again ? requestAnimationFrame(render) : undefined;
  };
  const wake = () => {
    frame ??= requestAnimationFrame(render);
  };

  const resize = () => {
    [canvas.width, canvas.height] = canvasSize(
      canvas.clientWidth,
      canvas.clientHeight,
      lite() ? LITE_SUPERSAMPLE : SUPERSAMPLE
    );
    (scene ?? ghost).draw(camera.eye, performance.now() / 1000);
    wake();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) wake();
  });
  visibility.observe(canvas);
  const touchTilts = controls === null ? null : addControls(controls, camera, wake, signal);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    visibility.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (switching?.pending) closeSkin(switching.pending);
  });

  const painted = () =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const sky = files.nebula.then(
    (faces) => {
      if (!signal.aborted) {
        ghost.setSky(faces);
        wake();
      }
      for (const face of faces) face.close();
    },
    () => undefined
  );
  const build = (full: ReturnType<typeof createScene>) => {
    scene = full;
    full.setTransition(skinTransition);
    full.setLite(lite());
    if (sun) full.setSun(sun);
    if (dirt !== null) full.setDirt(dirt);
    if (isStanceKind(stance)) full.setStance(stance, false, performance.now() / 1000);
    const posed = loaders.pose
      ? poseBeforeSkin(loaders.pose, signal, full, (reach) => {
          camera.refit(reach);
          wake();
        })
      : Promise.resolve();
    if (warp) full.setWarp('warp', false, performance.now() / 1000);
    if (siege) full.setSiege(true, false, performance.now() / 1000);
    const clipsFrom = (
      clips: Promise<StanceEntry | null> | undefined,
      set: (entry: StanceEntry) => number | null
    ) => {
      if (!clips) return;
      void Promise.all([clips, posed]).then(
        ([entry]) => {
          if (entry === null || signal.aborted || full !== scene) return;
          const reach = set(entry);
          if (reach !== null) camera.refit(reach);
          wake();
        },
        () => undefined
      );
    };
    clipsFrom(loaders.stances, full.setStances);
    clipsFrom(loaders.warps, full.setWarps);
    clipsFrom(loaders.sieges, full.setSiegeEntry);
    wake();
  };
  let turretRequest = 0;
  let fitSlots: HighSlots = highSlots ?? [];
  let fitSubsystems: ReadonlyArray<number> = subsystems ?? [];
  let placedTurrets: PlacedTurrets[] = [];
  let running = active;
  let moduleRequest = 0;
  const armGuns = async (full: ReturnType<typeof createScene>, firing: ReadonlySet<number>) => {
    if (!arms) return;
    const fitted = placedTurrets;
    await Promise.all(
      fitted.map(async ({ turret, mounts }) => {
        if (!turret.weapon || !mounts.slots.some((slot) => firing.has(slot))) return;
        const loaded = await arms(turret.weapon).catch(() => null);
        if (!loaded || signal.aborted) return;
        const { kind } = loaded.weapon.look;
        if (kind === 'missile') await compileAhead(gl, MISSILE_SHADERS, signal);
        else if (kind !== 'beam') await compileAhead(gl, [STRETCH_SHADERS[kind]], signal);
        if (loaded.sparks?.length) await compileAhead(gl, [sparkShaders], signal);
        if (signal.aborted || gl.isContextLost() || fitted !== placedTurrets) return;
        full.arm(turret, loaded);
        wake();
      })
    );
  };
  const runGuns = () =>
    withScene((full) => {
      const firing = new Set(running.slots);
      full.setGuns(firing, running.speeds);
      wake();
      armGuns(full, firing).catch(console.error);
    });
  const runModules = (animate: boolean) => {
    runGuns();
    if (!loaders.modules) return;
    const request = ++moduleRequest;
    const current = () => !signal.aborted && request === moduleRequest && !gl.isContextLost();
    void loaders.modules(running.modules ?? []).then(async (active) => {
      if (!current()) return;
      await compileAhead(gl, moduleShaders(active), signal);
      if (!current()) return;
      withScene((full) => {
        if (!current()) return;
        const driven = active.some(({ kind }) => kind === 'propulsion');
        full.setThrottle(driven, animate, performance.now() / 1000);
        full.setModules(active, animate);
        wake();
      });
    }, console.error);
  };
  const mountTurrets = (placed: PlacedTurrets[]) =>
    withScene((full) => {
      full.setTurrets(placed);
      placedTurrets = placed;
      runGuns();
    });
  const placeTurrets = () => {
    if (!loaders.turrets) return;
    const request = ++turretRequest;
    void loaders.turrets(fitSlots, fitSubsystems).then(
      (placed) => {
        if (signal.aborted || request !== turretRequest) return;
        mountTurrets(placed);
      },
      () => undefined
    );
  };
  resize();
  const built = painted()
    .then(() => Promise.all([sky, signal.aborted ? null : compileAhead(gl, SCENE_SHADERS, signal)]))
    .then(() => {
      if (!signal.aborted && !gl.isContextLost()) build(createScene(gl, files, ghost));
    })
    .catch((error: unknown) => {
      if (signal.aborted) return;
      console.error(error);
      onLost?.();
    });
  const withScene = (use: (full: ReturnType<typeof createScene>) => void) => {
    if (scene) use(scene);
    else
      void built.then(() => {
        if (scene && !signal.aborted) use(scene);
      });
  };
  if (highSlots) placeTurrets();
  if (active.slots?.length || active.modules?.length) runModules(false);

  const liven = () => {
    alive = animated;
    if (scene?.skinned) scene.setAlive(alive);
    wake();
  };
  const wear = (
    full: ReturnType<typeof createScene>,
    skin: Skin,
    animate: boolean,
    quiet: boolean,
    sweeps: boolean
  ) => {
    if (signal.aborted) {
      closeSkin(skin);
      return;
    }
    if (quiet) {
      camera.refit(full.setSkin(skin, alive));
      full.setOpaques(skin.opaques);
      if (switching?.pending) {
        closeSkin(switching.pending);
        switching.pending = skin;
      } else showLayers(skin);
      wake();
      return;
    }
    animated = animate;
    alive = animate;
    const step = nextSkinStep(full.skinned, sweeps, switching);
    if (switching?.pending) closeSkin(switching.pending);
    camera.refit(full.setSkin(skin, alive, step.keep));
    full.setOpaques(skin.opaques);
    if (step.kind === 'sweep') {
      switching = {
        kind: 'sweep',
        from: step.from,
        at: performance.now(),
        progress: step.from,
        pending: skin,
        changed: shownLayers !== layerLook(skin),
      };
      full.setSweep(Math.max(step.from, 0.0001), 1);
    } else {
      showLayers(skin);
      full.setSweep(1);
      if (step.kind === 'reveal') {
        switching = {
          kind: 'reveal',
          from: step.from,
          at: performance.now(),
          progress: step.from,
          pending: null,
          changed: false,
        };
        full.setFill(Math.max(step.from, 0.0001));
      } else {
        switching = null;
        full.setFill(1);
      }
    }
    wake();
  };
  return {
    get partCount() {
      return files.hull.parts.length;
    },
    async setBody(next, nextLoaders, skin, logos, fitted, animate) {
      fitSubsystems = fitted;
      const slots = fitSlots;
      const [placed] = await Promise.all([
        nextLoaders.turrets?.(slots, fitted).catch(() => []) ?? [],
        built,
      ]);
      const close = () => {
        closeFiles(next);
        for (const logo of logos) logo?.close();
      };
      if (signal.aborted || scene === null || gl.isContextLost()) {
        close();
        closeSkin(skin);
        return;
      }
      if (switching?.pending) closeSkin(switching.pending);
      switching = null;
      const { sky: kept } = ghost;
      renew(new Set([kept.nebula, kept.backdrop.sky]));
      files = next;
      loaders = nextLoaders;
      ghost = createGhost(gl, files, transparent, kept);
      build(createScene(gl, files, ghost));
      wear(scene, skin, animate, false, false);
      scene.setEmblems(logos);
      close();
      turretRequest += 1;
      if (slots === fitSlots && fitted === fitSubsystems) mountTurrets(placed);
      else placeTurrets();
      runModules(false);
    },
    setExpanded(on) {
      if (signal.aborted) return;
      expanded = on;
      scene?.setLite(lite());
      touchTilts?.(on);
      resize();
      liven();
    },
    setStance(kind, animate) {
      if (signal.aborted || !isStanceKind(kind)) return;
      withScene((full) => {
        stance = kind;
        full.setStance(kind, animate, performance.now() / 1000);
        wake();
      });
    },
    setBackground(faces, transparent, fade) {
      if (signal.aborted) {
        for (const bitmap of faces ?? []) bitmap.close();
        return;
      }
      ghost.setBackground(faces, transparent, fade);
      for (const bitmap of faces ?? []) bitmap.close();
      wake();
    },
    setPadding(value) {
      if (signal.aborted) return;
      ghost.setPadding(value);
      wake();
    },
    setSun(next) {
      if (signal.aborted) return;
      withScene((full) => {
        sun = next;
        full.setSun(next);
        wake();
      });
    },
    setDirt(level) {
      if (signal.aborted) return;
      withScene((full) => {
        dirt = level;
        full.setDirt(level);
        wake();
      });
    },
    async capture() {
      await built;
      return new Promise<Blob>((resolve, reject) => {
        if (signal.aborted) {
          reject(new Error('The ship is no longer shown'));
          return;
        }
        (scene ?? ghost).draw(camera.eye, performance.now() / 1000);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('The canvas could not be saved'))),
          'image/png'
        );
      });
    },
    setEmblems(logos) {
      const close = () => {
        for (const logo of logos) logo?.close();
      };
      if (signal.aborted) {
        close();
        return;
      }
      withScene((full) => {
        full.setEmblems(logos);
        close();
        wake();
      });
    },
    setHighSlots(slots) {
      if (signal.aborted) return;
      fitSlots = slots;
      placeTurrets();
    },
    setSubsystems(ids) {
      if (signal.aborted) return;
      fitSubsystems = ids;
      placeTurrets();
    },
    setActive(next, animate) {
      if (signal.aborted) return;
      running = next;
      runModules(animate);
    },
    setWarp(on, animate) {
      if (signal.aborted) return;
      withScene((full) => {
        warp = on;
        siege &&= !on;
        full.setWarp(on ? 'warp' : 'rest', animate, performance.now() / 1000);
        wake();
      });
    },
    setSiege(on, animate) {
      if (signal.aborted) return;
      withScene((full) => {
        siege = on;
        full.setSiege(on, animate, performance.now() / 1000);
        wake();
      });
    },
    applySkin(skin, animate, quiet = false, sweeps = animate) {
      if (scene) {
        wear(scene, skin, animate, quiet, sweeps);
        return;
      }
      return built.then(() => {
        if (scene) wear(scene, skin, animate, quiet, sweeps);
        else closeSkin(skin);
      });
    },
  };
}

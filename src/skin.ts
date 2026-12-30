import { readFlight, type Flight } from './shipSpeed.ts';
import type { WarpTiming } from './warpMix.ts';
import { readDistortion, type Distortion } from './distortion.ts';
import {
  texturesOf,
  readEffectDraws,
  withSpares,
  type EffectDraws,
  type EffectLayer,
  type EffectSet,
} from './effects.ts';
import { readAreaLooks, type AreaLooks } from './areaLooks.ts';
import { logoKinds, readBanners, type Banners } from './banners.ts';
import { readBoosters, type Boosters } from './boosters.ts';
import { particleFiles, readFlames, readFog, type FogDraw, type Particles } from './fog.ts';
import {
  emitterFiles,
  readEmitters,
  withEmitterMaps,
  withFired,
  type EmitterSet,
} from './emitters.ts';
import { isLines } from './lines.ts';
import type { GlowSet } from './glows.ts';
import type { MoveEntry } from './moves.ts';
import type { LightInners, LightWaves } from './pointLights.ts';
import type { StanceEntry } from './stances.ts';
import type { SpinEntry } from './spins.ts';
import { readLookLights, wornLights, type HullLights } from './lookLights.ts';
import { readSpotlights, type SpotlightSet } from './spotlights.ts';
import { fixedColors, fixedEffect } from './materialFixes.ts';
import type { DesignLook } from './designs.ts';
import { wornColors, type Paint, type PatternLayer } from './paints.ts';
import { loadOpaques, type PlacedTurrets } from './turretLoad.ts';
import type { Subsystems } from './turrets.ts';
type Rgb = [number, number, number];

export interface SkinMaterial {
  diffuse: Rgb;
  fresnel: Rgb;
  dust: Rgb;
  gloss: number;
}

export interface AreaColors {
  materials: [SkinMaterial, SkinMaterial, SkinMaterial, SkinMaterial];
  glow: Rgb;
}

export interface SkinColors extends AreaColors {
  areas?: Record<string, AreaColors>;
  spotlight?: Rgb[];
  turretUsage?: number[];
  lightColors?: Rgb[];
  heat?: Rgb[];
}

const isSlot = (slot: unknown): slot is 0 | 1 | 2 | 3 =>
  Number.isInteger(slot) && (slot as number) >= 0 && (slot as number) <= 3;

export function turretMaterials({ materials, turretUsage }: SkinColors): AreaColors['materials'] {
  if (!Array.isArray(turretUsage) || turretUsage.length !== 4 || !turretUsage.every(isSlot))
    return materials;
  const [a, b, c, d] = turretUsage;
  return [materials[a], materials[b], materials[c], materials[d]];
}

export type Cone = [
  x: number,
  y: number,
  z: number,
  length: number,
  width: number,
  intensity: number,
  tone: number,
];

export type Light = [
  x: number,
  y: number,
  z: number,
  size: number,
  kind: number,
  rate: number,
  phase: number,
];

export interface SkinDecal {
  rows: number[];
  axis: number[];
}

export interface PlaneSet<Texture> {
  maps: Texture[];
  haze: number;
  atlas: number;
  items: number[][];
}

export function skinBitmaps(skin: Skin): (ImageBitmap | null | undefined)[] {
  return [
    ...skin.sets,
    ...skin.surfaces,
    ...skin.normals,
    skin.decals?.atlas,
    skin.decals?.surface,
    skin.occlusion?.map,
    skin.noise?.dust,
    skin.noise?.heat,
    ...skin.planes.flatMap((set) => set.maps),
    ...(skin.banners?.maps ?? []),
    ...skin.glows.flatMap((set) => set.maps),
    ...skinEffects(skin).flatMap(texturesOf),
    ...particleFiles({ draws: skin.fog, masks: [] }),
    ...particleFiles({ draws: skin.warpFog ?? [], masks: [] }),
    ...particleFiles(skin.flames),
    ...(skin.warpFlames ? particleFiles(skin.warpFlames) : []),
    ...emitterFiles(skin.emitters),
    ...(skin.warpEmitters ? emitterFiles(skin.warpEmitters) : []),
    ...(skin.siege?.emitters ? emitterFiles(skin.siege.emitters) : []),
    ...Object.values(skin.events).flatMap(emitterFiles),
    ...particleFiles({ draws: skin.siege?.fog ?? [], masks: [] }),
    ...(skin.siege?.flames ? particleFiles(skin.siege.flames) : []),
    skin.boosters?.sprite,
    skin.boosters?.shape,
    skin.boosters?.gradient,
    skin.boosters?.close?.noise,
    skin.boosters?.close?.gradient,
    ...skin.spotlights.flatMap((set) => [set.cone, set.glow]),
    ...skin.pattern.map((layer) => layer.mask),
    ...(skin.finishes?.sets.flatMap((set) => set?.maps ?? []) ?? []),
    ...skin.opaques.flatMap((placed) => placed.turret.maps),
  ];
}

export interface Finish {
  sail?: [tile: number, angle: number];
  detail?: [tile: number, strength: number, z: number, w: number][];
  selector?: number[];
  albedo?: number[];
  fresnel?: number[];
}

export interface Finishes<Map> {
  sets: ((Finish & { maps: Map[] }) | null)[];
  runs: number[][];
}

export interface SpeedEffects<Texture> extends WarpTiming {
  fast: EffectSet<Texture>[];
  warp: EffectSet<Texture>[];
}

export function skinEffects(skin: Skin): readonly EffectDraws<ImageBitmap>[] {
  const smart = skin.smartLights ? [skin.smartLights] : [];
  const sieged = skin.siege?.effects ?? null;
  const speed = skin.speed;
  const inSiege = (sieged ?? []).map((set) => ({ ...set, warp: speed ? 8 : 4 }));
  const inFlight = speed
    ? [
        ...speed.fast.map((set) => ({ ...set, warp: 6 })),
        ...speed.warp.map((set) => ({ ...set, warp: 7 })),
      ]
    : [];
  const unsieged = (set: EffectDraws<ImageBitmap> & { group?: string }) => {
    if (set.group === SMART_GROUP || set.group === HULL_GROUP) return set;
    if (speed) return { ...set, warp: 5 };
    return sieged === null ? set : { ...set, warp: 3 };
  };
  if (skin.warpLights === null)
    return [...skin.effects.map(unsieged), ...smart, ...inFlight, ...inSiege];
  const atRest = (set: EffectDraws<ImageBitmap>) => ({ ...set, warp: 1 });
  return [
    ...skin.effects.map((set) => (set.group === SMART_GROUP ? atRest(set) : unsieged(set))),
    ...smart.map(atRest),
    ...skin.warpLights.map((set) => ({ ...set, warp: 2 })),
    ...inFlight,
    ...inSiege,
  ];
}

export function recessShading(
  occlusion: Skin['occlusion'],
  vertices: number,
  tallest: number
): ImageBitmap | null {
  if (occlusion === null || occlusion.vertices !== vertices) return null;
  const { map } = occlusion;
  return map.height <= tallest && map.width * map.height >= vertices ? map : null;
}

const SMART_GROUP = 'smart';
const HULL_GROUP = 'hull';

export interface Skin {
  sets: (ImageBitmap | null)[];
  surfaces: (ImageBitmap | null)[];
  normals: (ImageBitmap | null)[];
  colors: SkinColors;
  areaRuns: number[][] | null;
  areaLooks?: AreaLooks | null;
  noise?: { dust: ImageBitmap | null; heat: ImageBitmap | null };
  finishes: Finishes<ImageBitmap> | null;
  spins: SpinEntry | null;
  moves: MoveEntry | null;
  engines: number[][];
  boosters: Boosters<ImageBitmap> | null;
  lights: Light[];
  lightTones: number[][] | null;
  lightSizes: number[] | null;
  cones: Cone[];
  spotlights: SpotlightSet<ImageBitmap>[];
  decals: {
    atlas: ImageBitmap;
    items: SkinDecal[];
    surface: ImageBitmap | null;
    repeats: number[];
  } | null;
  banners?: Banners<ImageBitmap> | null;
  planes: PlaneSet<ImageBitmap>[];
  planeTints: number[][];
  haze: number[][];
  hazeTints: number[][];
  glows: GlowSet<ImageBitmap>[];
  glowTints: number[][];
  effects: EffectSet<ImageBitmap>[];
  smartLights: EffectDraws<ImageBitmap> | null;
  warpLights: EffectSet<ImageBitmap>[] | null;
  speed: SpeedEffects<ImageBitmap> | null;
  flight: Flight | null;
  fog: FogDraw<ImageBitmap>[];
  warpFog: FogDraw<ImageBitmap>[] | null;
  flames: Particles<ImageBitmap>;
  warpFlames: Particles<ImageBitmap> | null;
  emitters: EmitterSet<ImageBitmap>;
  warpEmitters: EmitterSet<ImageBitmap> | null;
  siege: SiegeLook | null;
  events: Record<ParticleEvent, EmitterSet<ImageBitmap>>;
  pointLights: unknown;
  pointCones: unknown;
  spotLights: unknown;
  planeLights: unknown;
  riderLamps: unknown;
  lightInners: LightInners | undefined;
  lightWaves: LightWaves | undefined;
  riderLampInners: unknown;
  spotCones: unknown;
  riderLampCones: unknown;
  occlusion: { map: ImageBitmap; vertices: number } | null;
  pattern: PatternLayer<ImageBitmap>[];
  design?: DesignLook | null;
  opaques: PlacedTurrets[];
  omitted: SkinDetail;
}

export interface SkinDetail {
  siege: boolean;
  bends: boolean;
}

export const PARTICLE_EVENTS = {
  siege: 'emittersOnSiege',
  siegeExit: 'emittersOnSiegeExit',
  warpExit: 'emittersOnWarpExit',
} as const;

export type ParticleEvent = keyof typeof PARTICLE_EVENTS;

const eachEvent = <Value>(of: (key: string, event: ParticleEvent) => Value) =>
  Object.fromEntries(
    Object.entries(PARTICLE_EVENTS).map(([event, key]) => [
      event,
      of(key, event as ParticleEvent),
    ])
  ) as Record<ParticleEvent, Value>;

interface WaveTable {
  signals?: unknown;
  looks?: Record<string, Record<string, LightWaves>>;
}

interface RiderLampSet {
  lamps?: unknown;
  lampInners?: unknown;
  lampCones?: unknown;
  moreLamps?: unknown;
  moreLampInners?: unknown;
  moreLampCones?: unknown;
}

const riderLampsOf = (set: RiderLampSet | null | undefined) =>
  set?.moreLamps
    ? {
        riderLamps: set.moreLamps,
        riderLampInners: set.moreLampInners,
        riderLampCones: set.moreLampCones,
      }
    : {
        riderLamps: set?.lamps ?? null,
        riderLampInners: set?.lampInners,
        riderLampCones: set?.lampCones,
      };

interface LightLists {
  pointLights?: unknown;
  pointCones?: unknown;
  spotLights?: unknown;
  spotCones?: unknown;
  planeLights?: unknown;
  lightInners?: LightInners;
  lightWaves?: LightWaves;
}

type MoreLights = LightLists & { siege?: LightLists };

export interface SiegeLook {
  effects: EffectSet<ImageBitmap>[] | null;
  fog: FogDraw<ImageBitmap>[] | null;
  flames: Particles<ImageBitmap> | null;
  emitters: EmitterSet<ImageBitmap> | null;
  pointLights: unknown;
  pointCones: unknown;
  spotLights: unknown;
  riderLamps: unknown;
  lightInners: LightInners | undefined;
  lightWaves: LightWaves | undefined;
  riderLampInners: unknown;
  spotCones: unknown;
  riderLampCones: unknown;
}

const SIEGE_KEYS = [
  'effectsInSiege',
  'pointLightsInSiege',
  'spotLightsInSiege',
  'fogInSiege',
  'flamesInSiege',
  'emittersInSiege',
  'emittersOnSiege',
  'emittersShownInSiege',
  'lightInnersInSiege',
  'lightWavesInSiege',
] as const;

function siegeLook(
  skins: SkinIndex | null,
  key: (typeof SIEGE_KEYS)[number],
  hull: string,
  faction: string
): unknown {
  if (key === 'effectsInSiege') return skins?.[key]?.[`${hull}__${faction}`];
  const table = key === 'lightWavesInSiege' ? skins?.[key]?.looks : skins?.[key];
  return table?.[hull]?.[faction];
}

const EMPTY_DIRT_MAP = 'wd1_t1';

export async function hasDirtMap(source: SkinSource, typeId: number) {
  const skins = await source.index();
  const [hull = '', faction = ''] = skins?.types[typeId] ?? [];
  if (hull === EMPTY_DIRT_MAP) return false;
  const parts = skins?.hulls[`${hull}__${faction}`] ?? skins?.hulls[hull] ?? [];
  return parts.some((part) => part !== null && skins?.surfaces?.[part] !== undefined);
}

const bannersOf = (skins: SkinIndex | null, hull = '', faction = '') =>
  readBanners(skins?.bannerLook, skins?.banners?.[hull]?.[faction]);

export async function logosOf(source: SkinSource, typeId: number) {
  const skins = await source.index();
  return logoKinds(bannersOf(skins, ...(skins?.types[typeId] ?? [])));
}

export async function hasSiegeLook(source: SkinSource, typeId: number) {
  const skins = await source.index();
  const [hull = '', faction = ''] = skins?.types[typeId] ?? [];
  return SIEGE_KEYS.some((key) => siegeLook(skins, key, hull, faction) !== undefined);
}

export interface BodyPaint {
  parts?: Record<string, (string | null)[]>;
  normals?: Record<string, string>;
  surfaces?: Record<string, string>;
  looks?: Record<string, Record<string, unknown>>;
  hulls?: Record<string, (number[] | null)[]>;
  hullMaterials?: Record<string, (SkinMaterial | null)[]>;
}

export type BodyLook = Record<string, Record<string, unknown>> & {
  paints?: Record<string, BodyPaint>;
};

export interface SkinIndex {
  bodyPaints?: Record<string, BodyPaint>;
  shapes?: Record<string, number[]>;
  cloakStarts?: Record<string, number[]>;
  flight?: Record<string, unknown>;
  effectsInSiege?: Record<string, string>;
  pointLightsInSiege?: Record<string, Record<string, unknown>>;
  pointConesInSiege?: Record<string, Record<string, unknown>>;
  spotLightsInSiege?: Record<string, Record<string, unknown>>;
  spotConesInSiege?: Record<string, Record<string, unknown>>;
  lightInners?: Record<string, Record<string, LightInners>>;
  lightInnersInSiege?: Record<string, Record<string, LightInners>>;
  lightWaves?: WaveTable;
  lightWavesInSiege?: WaveTable;
  fogInSiege?: Record<string, Record<string, unknown>>;
  flamesInSiege?: Record<string, Record<string, unknown>>;
  emittersInSiege?: Record<string, Record<string, unknown>>;
  emittersOnSiege?: Record<string, Record<string, unknown>>;
  emittersOnSiegeExit?: Record<string, Record<string, unknown>>;
  emittersShownInSiege?: Record<string, Record<string, unknown>>;
  emittersShownInWarp?: Record<string, Record<string, unknown>>;
  emittersOnWarpExit?: Record<string, Record<string, unknown>>;
  types: Record<string, [hull: string, faction: string]>;
  hulls: Record<string, (string | null)[]>;
  engines?: Record<string, number[][]>;
  boosters?: Record<string, unknown>;
  boosterLooks?: unknown;
  lights?: Record<string, Light[]>;
  lightTones?: Record<string, number[][]>;
  lightSizes?: Record<string, number[]>;
  cones?: Record<string, Cone[]>;
  normals?: Record<string, string>;
  surfaces?: Record<string, string>;
  areas?: Record<string, number[][]>;
  areaLooks?: Record<string, unknown>;
  noise?: { dust?: string; heat?: string };
  finishes?: Record<string, Finishes<string>>;
  spins?: Record<string, SpinEntry>;
  moves?: Record<string, MoveEntry>;
  stances?: Record<string, string>;
  warps?: Record<string, string>;
  siege?: Record<string, string>;
  decals?: Record<string, { file: string; items: SkinDecal[] }>;
  decalSurfaces?: Record<string, { file: string; repeats: number[] }>;
  bannerLook?: unknown;
  banners?: Record<string, Record<string, unknown>>;
  planes?: Record<string, PlaneSet<string>[]>;
  planeTints?: Record<string, number[][]>;
  haze?: Record<string, number[][]>;
  hazeTints?: Record<string, number[][]>;
  glows?: Record<string, GlowSet<string>[]>;
  glowTints?: Record<string, number[][]>;
  effectSets?: Record<string, string>;
  hullEffects?: Record<string, string>;
  riderSets?: Record<string, string>;
  moreEffects?: Record<string, string>;
  smartLightsInWarp?: Record<string, string>;
  effectsInWarp?: Record<string, string>;
  spotlights?: Record<string, string>;
  lookLights?: Record<string, string>;
  moreLights?: Record<string, string>;
  pointLights?: Record<string, Record<string, unknown>>;
  pointCones?: Record<string, Record<string, unknown>>;
  spotLights?: Record<string, Record<string, unknown>>;
  spotCones?: Record<string, Record<string, unknown>>;
  planeLights?: Record<string, Record<string, unknown>>;
  smartLights?: Record<string, Record<string, unknown>>;
  fog?: Record<string, Record<string, unknown>>;
  fogInWarp?: Record<string, Record<string, unknown>>;
  flames?: Record<string, Record<string, unknown>>;
  flamesInWarp?: Record<string, Record<string, unknown>>;
  emitters?: Record<string, Record<string, unknown>>;
  emittersInWarp?: Record<string, Record<string, unknown>>;
  emittersFired?: Record<string, Record<string, unknown>>;
  occlusion?: Record<string, { file?: unknown; vertices?: unknown }>;
  factions: Record<string, SkinColors>;
  turrets?: Record<string, string>;
  turretIndex?: string;
  subsystems?: Subsystems;
  opaqueParts?: Record<string, Record<string, string>>;
  paints?: string;
  designs?: string;
  blockedMaterials?: Record<string, Record<string, number>>;
}

export interface SkinSource {
  base: string;
  root?: SkinSource;
  index(): Promise<SkinIndex | null>;
  hold(): () => void;
}

async function readIndex(base: string): Promise<SkinIndex | null> {
  const response = await fetch(`${base}skins.json`, { priority: 'low' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`skins.json: ${response.status}`);
  const type = response.headers.get('content-type') ?? '';
  return type.includes('json') ? ((await response.json()) as SkinIndex) : null;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

export function skinSource(base: string): SkinSource {
  let index: Promise<SkinIndex | null> | null = null;
  const holds = new Set<Promise<void>>();
  return {
    base,
    index() {
      index ??= new Promise((resolve) => setTimeout(resolve, 0))
        .then(() => Promise.all(holds))
        .then(() => readIndex(base))
        .catch((error: unknown) => {
          index = null;
          throw error;
        });
      return index;
    },
    hold() {
      const { promise, resolve } = deferred();
      holds.add(promise);
      return () => {
        holds.delete(promise);
        resolve();
      };
    },
  };
}

export type IdlePose = Pick<Skin, 'spins' | 'moves' | 'lights' | 'engines' | 'cones'>;

export async function loadIdlePose(source: SkinSource, typeId: number): Promise<IdlePose | null> {
  const skins = await source.index();
  const [hull] = skins?.types[typeId] ?? [];
  if (hull === undefined) return null;
  return {
    spins: skins?.spins?.[hull] ?? null,
    moves: skins?.moves?.[hull] ?? null,
    lights: skins?.lights?.[hull] ?? [],
    engines: skins?.engines?.[hull] ?? [],
    cones: skins?.cones?.[hull] ?? [],
  };
}

type ClipFolder = 'stances' | 'warps' | 'siege';

async function clipFile(source: SkinSource, typeId: number, folder: ClipFolder) {
  const skins = await source.index();
  const [hull] = skins?.types[typeId] ?? [];
  return hull === undefined ? undefined : skins?.[folder]?.[hull];
}

export const hasClips = async (source: SkinSource, typeId: number, folder: ClipFolder) =>
  (await clipFile(source, typeId, folder)) !== undefined;

export async function loadClips(
  source: SkinSource,
  typeId: number,
  signal: AbortSignal,
  folder: ClipFolder = 'stances'
): Promise<StanceEntry | null> {
  const file = await clipFile(source, typeId, folder);
  if (file === undefined) return null;
  const response = await fetch(`${source.base}${folder}/${file}.json`, {
    signal,
  });
  if (!response.ok) throw new Error(`${folder}/${file}.json: ${response.status}`);
  return (await response.json()) as StanceEntry;
}

export const loadStances = (source: SkinSource, typeId: number, signal: AbortSignal) =>
  loadClips(source, typeId, signal);

export async function loadSkin(
  source: SkinSource,
  typeId: number,
  partCount: number,
  signal: AbortSignal,
  particles = true,
  paint: Paint | null = null,
  detail: SkinDetail = { siege: true, bends: true }
): Promise<Skin | null> {
  const skins = await source.index();
  const [hull, faction] = skins?.types[typeId] ?? [];
  const own = `${hull}__${faction}`;
  const names =
    hull === undefined ? undefined : (paint?.parts ?? skins?.hulls[own] ?? skins?.hulls[hull]);
  const look = paint?.look ?? null;
  const worn = <Value>(field: string, plain: Value | undefined): Value | undefined =>
    look !== null && field in look ? ((look[field] ?? undefined) as Value | undefined) : plain;
  const ownColors = faction === undefined ? undefined : skins?.factions[faction];
  const colors =
    ownColors &&
    fixedColors(
      wornColors(
        paint?.colors ?? ownColors,
        paint?.materials ?? null,
        skins?.blockedMaterials?.[hull ?? '']
      )
    );
  if (!names || !colors || names.length !== partCount) return null;
  const cache = new Map<string, Promise<ImageBitmap>>();
  const image = (file: string, folder = 'sets') => {
    let loaded = cache.get(`${folder}/${file}`);
    if (!loaded) {
      loaded = fetch(`${source.base}${folder}/${file}.webp`, { signal })
        .then((response) => {
          if (!response.ok) throw new Error(`${file}: ${response.status}`);
          return response.blob();
        })
        .then((blob) =>
          createImageBitmap(blob, {
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none',
          })
        );
      cache.set(`${folder}/${file}`, loaded);
    }
    return loaded;
  };
  const orNull = <Loaded>(loading: Promise<Loaded>) =>
    loading.catch((error: unknown) => {
      if (signal.aborted) throw error;
      return null;
    });
  const effectFile = <Loaded = unknown>(file: string | undefined): Promise<Loaded | null> =>
    file === undefined
      ? Promise.resolve(null)
      : orNull(
          fetch(`${source.base}effects/${file}.json`, { signal }).then(async (response) => {
            if (!response.ok) return null;
            const data = (await response.json()) as Loaded;
            return faction?.startsWith('triglavian') ? fixedEffect(data) : data;
          })
        );
  const normalFiles = skins?.normals ?? {};
  const wanted = names.map((name) => (name === null ? null : image(name)));
  const optional = (files: Record<string, string>, worn: Record<string, string> = {}) =>
    names.map((name) => {
      const file = name === null ? undefined : (worn[name] ?? files[name]);
      if (file === undefined) return null;
      return orNull(image(file));
    });
  const wantedNormals = optional(normalFiles, paint?.normals);
  const wantedSurfaces = optional(skins?.surfaces ?? {}, paint?.surfaces);
  const decalEntry = worn('decals', skins?.decals?.[own]);
  const decalSurface = worn('decalSurfaces', skins?.decalSurfaces?.[own]);
  const decalImage = (file: string) =>
    orNull(
      fetch(`${source.base}decals/${file}.webp`, { signal })
        .then((response) => (response.ok ? response.blob() : null))
        .then((blob) =>
          blob
            ? createImageBitmap(blob, {
                colorSpaceConversion: 'none',
                premultiplyAlpha: 'none',
              })
            : null
        )
    );
  const wantedDecals = decalEntry ? decalImage(decalEntry.file) : Promise.resolve(null);
  const wantedDecalSurface =
    decalEntry && decalSurface?.repeats.length === decalEntry.items.length
      ? decalImage(decalSurface.file)
      : Promise.resolve(null);
  const shading = skins?.occlusion?.[hull ?? ''];
  const shadingFile = typeof shading?.file === 'string' ? shading.file : null;
  const shadedVertices = typeof shading?.vertices === 'number' ? shading.vertices : null;
  const wantedOcclusion =
    shadingFile !== null && shadedVertices !== null
      ? orNull(image(shadingFile, 'occlusion'))
      : Promise.resolve(null);
  const wantedOpaques = loadOpaques(
    source.base,
    worn('opaqueParts', skins?.opaqueParts?.[hull ?? '']?.[faction ?? '']),
    signal
  );
  const painted = <Set>(sets: Set[] | undefined, tints: number[][] | null | undefined) => ({
    sets: tints ? (sets ?? []) : [],
    tints: tints ?? [],
  });
  const ownLights: HullLights = {
    lights: skins?.lights?.[hull ?? ''] ?? [],
    lightTones: skins?.lightTones?.[hull ?? ''] ?? null,
    lightSizes: skins?.lightSizes?.[hull ?? ''] ?? null,
    cones: skins?.cones?.[hull ?? ''] ?? [],
    spins: skins?.spins?.[hull ?? ''] ?? null,
    moves: skins?.moves?.[hull ?? ''] ?? null,
    planes: painted(skins?.planes?.[hull ?? ''], worn('planeTints', skins?.planeTints?.[own])),
    glows: painted(skins?.glows?.[hull ?? ''], worn('glowTints', skins?.glowTints?.[own])),
    haze: {
      items: skins?.haze?.[hull ?? ''] ?? [],
      tints: worn('hazeTints', skins?.hazeTints?.[own]) ?? [],
    },
  };
  const lookFile = effectFile(worn('lookLights', skins?.lookLights?.[own]));
  const wantedLook = lookFile.then(async (file) => {
    const lit = wornLights(ownLights, readLookLights(file));
    const files = [...new Set([...lit.planes.sets, ...lit.glows.sets].flatMap((set) => set.maps))];
    const settled = await Promise.allSettled(files.map((name) => orNull(image(name, 'planes'))));
    return { lit, files, settled };
  });
  const smartLights = readEffectDraws(
    worn('smartLights', skins?.smartLights?.[hull ?? '']?.[faction ?? ''])
  );
  const sieging = particles && detail.siege;
  const bendOf = (entry: unknown) =>
    detail.bends ? (readDistortion(entry) ?? undefined) : undefined;
  const fogDraws = particles ? readFog(skins?.fog?.[hull ?? '']?.[faction ?? '']) : [];
  const warpFogEntry = particles ? skins?.fogInWarp?.[hull ?? '']?.[faction ?? ''] : undefined;
  const warpFogDraws = warpFogEntry === undefined ? null : readFog(warpFogEntry);
  const flameDraws = particles
    ? readFlames(skins?.flames?.[hull ?? '']?.[faction ?? ''])
    : { draws: [], masks: [] };
  const warpFlameEntry = particles ? skins?.flamesInWarp?.[hull ?? '']?.[faction ?? ''] : undefined;
  const warpFlameDraws = warpFlameEntry === undefined ? null : readFlames(warpFlameEntry);
  const emitterSet = withFired(
    readEmitters(particles ? skins?.emitters?.[hull ?? '']?.[faction ?? ''] : undefined),
    readEmitters(particles ? skins?.emittersFired?.[hull ?? '']?.[faction ?? ''] : undefined)
  );
  const warpEmitterEntry = particles
    ? skins?.emittersInWarp?.[hull ?? '']?.[faction ?? '']
    : undefined;
  const shownIn = (key: 'emittersShownInSiege' | 'emittersShownInWarp') =>
    readEmitters(particles ? skins?.[key]?.[hull ?? '']?.[faction ?? ''] : undefined);
  const warpShown = shownIn('emittersShownInWarp');
  const warpEmitterSet =
    warpEmitterEntry === undefined && warpShown.emitters.length === 0
      ? null
      : withFired(readEmitters(warpEmitterEntry), warpShown);
  const siegeFogEntry = sieging ? skins?.fogInSiege?.[hull ?? '']?.[faction ?? ''] : undefined;
  const siegeFogDraws = siegeFogEntry === undefined ? null : readFog(siegeFogEntry);
  const siegeFlameEntry = sieging
    ? skins?.flamesInSiege?.[hull ?? '']?.[faction ?? '']
    : undefined;
  const siegeFlameDraws = siegeFlameEntry === undefined ? null : readFlames(siegeFlameEntry);
  const siegeEmitterEntry = sieging
    ? skins?.emittersInSiege?.[hull ?? '']?.[faction ?? '']
    : undefined;
  const siegeShown = detail.siege ? shownIn('emittersShownInSiege') : readEmitters(undefined);
  const siegeEmitterSet =
    siegeEmitterEntry === undefined && siegeShown.emitters.length === 0
      ? null
      : withFired(
          siegeEmitterEntry === undefined ? emitterSet : readEmitters(siegeEmitterEntry),
          siegeShown
        );
  const eventSets = eachEvent((key, event) =>
    readEmitters(
      (event === 'warpExit' ? particles : sieging)
        ? (skins?.[key as (typeof PARTICLE_EVENTS)[ParticleEvent]]?.[hull ?? '']?.[faction ?? ''])
        : undefined
    )
  );
  const fogFiles = [
    ...new Set([
      ...particleFiles({
        draws: [...fogDraws, ...(warpFogDraws ?? []), ...(siegeFogDraws ?? [])],
        masks: [],
      }),
      ...particleFiles(flameDraws),
      ...(warpFlameDraws ? particleFiles(warpFlameDraws) : []),
      ...emitterFiles(emitterSet),
      ...(warpEmitterSet ? emitterFiles(warpEmitterSet) : []),
      ...(siegeFlameDraws ? particleFiles(siegeFlameDraws) : []),
      ...(siegeEmitterSet ? emitterFiles(siegeEmitterSet) : []),
      ...Object.values(eventSets).flatMap(emitterFiles),
    ]),
  ];
  const wantedFog = fogFiles.map((file) => orNull(image(file, 'effects')));
  const boosterEntry = readBoosters(skins?.boosters?.[hull ?? ''], skins?.boosterLooks, faction);
  const wantedBoosters = boosterEntry
    ? [
        boosterEntry.sprite,
        boosterEntry.shape,
        boosterEntry.gradient,
        ...(boosterEntry.close ? [boosterEntry.close.noise, boosterEntry.close.gradient] : []),
      ].map((file) => orNull(image(file, 'effects')))
    : [];
  const hullSets = effectFile<EffectSet<string>[]>(worn('effectSets', skins?.effectSets?.[own]));
  const moreSets = effectFile<EffectSet<string>[]>(worn('moreEffects', skins?.moreEffects?.[own]));
  const warpSets = effectFile<EffectSet<string>[]>(
    worn('smartLightsInWarp', skins?.smartLightsInWarp?.[own])
  );
  const speedSets = effectFile<Omit<SpeedEffects<string>, 'warp'> & { warp?: EffectSet<string>[] }>(
    worn('effectsInWarp', skins?.effectsInWarp?.[own])
  );
  const siegeSets = effectFile<EffectSet<string>[]>(
    detail.siege ? worn('effectsInSiege', skins?.effectsInSiege?.[own]) : undefined
  );
  const areaSets = effectFile<EffectSet<string>[]>(skins?.hullEffects?.[hull ?? '']);
  const ridersEntry = effectFile(worn('riderSets', skins?.riderSets?.[own]));
  const riders = ridersEntry.then(readEffectDraws);
  const wantedEffects = Promise.all([
    hullSets,
    riders,
    moreSets,
    warpSets,
    siegeSets,
    areaSets,
    speedSets,
  ]).then(
    async ([loaded, ridden, more, warpLit, sieged, areas, flown]) => {
      const speed = flown && {
        ...flown,
        fast: withSpares(flown.fast),
        warp: withSpares(flown.warp ?? flown.fast),
      };
      const warp = warpLit && withSpares(warpLit);
      const siege = sieged && withSpares(sieged);
      const sets = withSpares<EffectSet<string>>([
        ...(loaded ?? []),
        ...(more ?? []),
        ...(areas ?? []),
        ...(ridden ? [{ ...ridden, group: 'riders' }] : []),
      ]);
      const files = [
        ...new Set(
          [
            ...sets,
            ...(warp ?? []),
            ...(siege ?? []),
            ...(speed?.fast ?? []),
            ...(speed?.warp ?? []),
            ...(smartLights ? [smartLights] : []),
          ].flatMap((set) =>
            texturesOf({ ...set, distortion: bendOf(set.distortion) })
          )
        ),
      ];
      const settled = await Promise.allSettled(files.map((file) => orNull(image(file, 'effects'))));
      return { sets, warp, siege, speed, files, settled };
    }
  );
  const wantedMoreLights = effectFile<MoreLights>(worn('moreLights', skins?.moreLights?.[own]));
  const spotlightSets = effectFile(worn('spotlights', skins?.spotlights?.[own])).then(
    readSpotlights
  );
  const wantedSpotlights = spotlightSets.then(async (sets) => {
    const files = [...new Set(sets.flatMap((set) => [set.cone, set.glow]))];
    const settled = await Promise.allSettled(files.map((file) => orNull(image(file, 'effects'))));
    return { sets, files, settled };
  });
  const bannerEntry = bannersOf(skins, hull, faction);
  const wantedBanners = (bannerEntry?.maps ?? []).map((file) => orNull(image(file, 'planes')));
  const wantedPattern = (paint?.pattern ?? []).map((layer) => orNull(image(layer.mask, 'planes')));
  const areaLooks = readAreaLooks(skins?.areaLooks?.[hull ?? '']);
  const heated = areaLooks?.looks.some((look) => look.heat !== null) ?? false;
  const wantedNoise = [skins?.noise?.dust, heated ? skins?.noise?.heat : undefined].map((file) =>
    file === undefined ? Promise.resolve(null) : orNull(image(file, 'planes'))
  );
  const finishEntry = skins?.finishes?.[hull ?? ''];
  const finishFiles = [...new Set((finishEntry?.sets ?? []).flatMap((set) => set?.maps ?? []))];
  const wantedFinishes = finishFiles.map((file) => orNull(image(file, 'planes')));
  const [
    settled,
    settledNormals,
    settledSurfaces,
    [settledAtlas, settledDecalSurface],
    [settledLook],
    [settledEffectSets],
    [settledOcclusion],
    settledFog,
    settledBoosters,
    [settledSpotlightSets],
    settledPattern,
    settledNoise,
    settledFinishes,
    settledBanners,
    [settledMoreLights],
  ] = await Promise.all([
    Promise.allSettled(wanted),
    Promise.allSettled(wantedNormals),
    Promise.allSettled(wantedSurfaces),
    Promise.allSettled([wantedDecals, wantedDecalSurface]),
    Promise.allSettled([wantedLook]),
    Promise.allSettled([wantedEffects]),
    Promise.allSettled([wantedOcclusion]),
    Promise.allSettled(wantedFog),
    Promise.allSettled(wantedBoosters),
    Promise.allSettled([wantedSpotlights]),
    Promise.allSettled(wantedPattern),
    Promise.allSettled(wantedNoise),
    Promise.allSettled(wantedFinishes),
    Promise.allSettled(wantedBanners),
    Promise.allSettled([wantedMoreLights]),
  ]);
  const effectLoad =
    settledEffectSets.status === 'fulfilled'
      ? settledEffectSets.value
      : { sets: [], warp: null, siege: null, speed: null, files: [], settled: [] };
  const spotlightLoad =
    settledSpotlightSets.status === 'fulfilled'
      ? settledSpotlightSets.value
      : { sets: [], files: [], settled: [] };
  const lookLoad =
    settledLook.status === 'fulfilled'
      ? settledLook.value
      : { lit: ownLights, files: [], settled: [] };
  const all = [
    ...spotlightLoad.settled,
    ...settled,
    ...settledNormals,
    ...settledSurfaces,
    settledAtlas,
    settledDecalSurface,
    ...lookLoad.settled,
    ...effectLoad.settled,
    settledOcclusion,
    ...settledFog,
    ...settledBoosters,
    ...settledPattern,
    ...settledNoise,
    ...settledBanners,
    ...settledFinishes,
  ];
  const failed = [
    ...all,
    settledEffectSets,
    settledSpotlightSets,
    settledLook,
    settledMoreLights,
  ].find(
    (result) => result.status === 'rejected'
  );
  if (failed) {
    for (const result of all) if (result.status === 'fulfilled') result.value?.close();
    throw failed.reason;
  }
  const bitmap = (result: PromiseSettledResult<ImageBitmap | null>) =>
    result.status === 'fulfilled' ? result.value : null;
  const sets = settled.map(bitmap);
  const normals = settledNormals.map(bitmap);
  const surfaces = settledSurfaces.map(bitmap);
  const atlas = bitmap(settledAtlas);
  const decalSurfaceMap = atlas ? bitmap(settledDecalSurface) : null;
  if (!atlas) bitmap(settledDecalSurface)?.close();
  const shadingMap = bitmap(settledOcclusion);
  const planeMaps = new Map(lookLoad.files.map((file, i) => [file, bitmap(lookLoad.settled[i]!)]));
  const mapped = <Mapped extends { maps: string[] }>(sets: Mapped[]) =>
    sets.flatMap((set) => {
      const maps = set.maps.flatMap((file) => planeMaps.get(file) ?? []);
      return maps.length === set.maps.length ? [{ ...set, maps }] : [];
    });
  const planes = mapped(lookLoad.lit.planes.sets);
  const glows = mapped(lookLoad.lit.glows.sets);
  const shown = new Set([
    ...[...planes, ...glows].flatMap((set) => set.maps),
    ...settledPattern.map(bitmap),
  ]);
  for (const map of planeMaps.values()) if (map && !shown.has(map)) map.close();
  const effectMaps = new Map(
    effectLoad.files.map((file, i) => [file, bitmap(effectLoad.settled[i]!)])
  );
  const found = (files: readonly string[]) => {
    const maps = files.flatMap((file) => effectMaps.get(file) ?? []);
    return maps.length === files.length ? maps : null;
  };
  const withMaps = (layers: readonly EffectLayer<string>[]) =>
    layers.flatMap(({ second, glass, motion, cube, volume, ...layer }) => {
      const maps = found(layer.maps);
      const more = second && found(second.maps);
      const shine = glass && found(glass.maps);
      const flow = motion && found(motion.maps);
      const faces = cube && found(cube.maps);
      const solid = volume && found(volume.maps);
      if (!maps || [more, shine, flow, faces, solid].includes(null)) return [];
      return [
        {
          ...layer,
          maps,
          ...(second ? { second: { ...second, maps: more! } } : {}),
          ...(glass ? { glass: { ...glass, maps: shine! } } : {}),
          ...(motion ? { motion: { ...motion, maps: flow! } } : {}),
          ...(cube ? { cube: { ...cube, maps: faces! } } : {}),
          ...(volume ? { volume: { ...volume, maps: solid! } } : {}),
        },
      ];
    });
  const bent = (entry: unknown): Distortion<ImageBitmap> | undefined => {
    const read = bendOf(entry);
    if (!read) return undefined;
    const layers = read.layers.flatMap((layer) => {
      const maps = found(layer.maps);
      return maps ? [{ ...layer, maps }] : [];
    });
    return { meshes: read.meshes, layers };
  };
  const drawn = <Set extends EffectDraws<string>>({ distortion, ...set }: Set) => ({
    ...set,
    spares: undefined,
    distortion: bent(distortion),
    layers: withMaps(set.layers),
    alphaLayers: withMaps(set.alphaLayers ?? []),
    moreLayers: withMaps(set.moreLayers ?? []),
    shadedLayers: withMaps(set.shadedLayers ?? []),
    insideLayers: withMaps(set.insideLayers ?? []),
    cubeLayers: withMaps(set.cubeLayers ?? []),
    volumeLayers: withMaps(set.volumeLayers ?? []),
    traffic: (set.traffic ?? []).flatMap((flight) => {
      const map = found([flight.map]);
      return map ? [{ ...flight, map: map[0]! }] : [];
    }),
    lines: (set.lines ?? []).flatMap((line) => {
      const map = isLines(line) ? found([line.map]) : null;
      return map ? [{ ...line, map: map[0]! }] : [];
    }),
  });
  const effects = effectLoad.sets.map(drawn);
  const warpLights = effectLoad.warp?.map(drawn) ?? null;
  const siegeEffects = effectLoad.siege?.map(drawn) ?? null;
  const smart = smartLights ? drawn(smartLights) : null;
  const speed = effectLoad.speed
    ? {
        ...effectLoad.speed,
        fast: effectLoad.speed.fast.map(drawn),
        warp: effectLoad.speed.warp.map(drawn),
      }
    : null;
  const lit = new Set(
    [
      ...effects,
      ...(warpLights ?? []),
      ...(siegeEffects ?? []),
      ...(speed ? [...speed.fast, ...speed.warp] : []),
      ...(smart ? [smart] : []),
    ].flatMap(texturesOf)
  );
  const spotlightMaps = new Map(
    spotlightLoad.files.map((file, i) => [file, bitmap(spotlightLoad.settled[i]!)])
  );
  const spotlights = spotlightLoad.sets.flatMap((set) => {
    const cone = spotlightMaps.get(set.cone);
    const glow = spotlightMaps.get(set.glow);
    return cone && glow ? [{ ...set, cone, glow }] : [];
  });
  const spotlit = new Set(spotlights.flatMap((set) => [set.cone, set.glow]));
  for (const map of spotlightMaps.values()) if (map && !spotlit.has(map)) map.close();
  for (const map of effectMaps.values()) if (map && !lit.has(map) && !spotlit.has(map)) map.close();
  const fogMaps = new Map(fogFiles.map((file, i) => [file, bitmap(settledFog[i]!)]));
  const loaded = (file: string | undefined) =>
    file === undefined ? undefined : (fogMaps.get(file) ?? null);
  const fogged = ({ draws, masks }: Particles<string>): Particles<ImageBitmap> => ({
    draws: draws.flatMap(({ flow: flowFile, glow: glowFile, ...draw }) => {
      const [flipbook, ramp] = draw.maps.map(loaded);
      const [flow, glow] = [loaded(flowFile), loaded(glowFile)];
      if (!flipbook || !ramp || flow === null || glow === null) return [];
      return [
        {
          ...draw,
          maps: [flipbook, ramp],
          ...(flow ? { flow } : {}),
          ...(glow ? { glow } : {}),
        },
      ];
    }),
    masks: masks.flatMap((draw) => {
      const [one, two, mask] = draw.maps.map(loaded);
      return one && two && mask ? [{ ...draw, maps: [one, two, mask] }] : [];
    }),
  });
  const fog = fogged({ draws: fogDraws, masks: [] }).draws;
  const warpFog = warpFogDraws && fogged({ draws: warpFogDraws, masks: [] }).draws;
  const flames = fogged(flameDraws);
  const warpFlames = warpFlameDraws && fogged(warpFlameDraws);
  const emitters = withEmitterMaps(emitterSet, loaded);
  const warpEmitters = warpEmitterSet && withEmitterMaps(warpEmitterSet, loaded);
  const siegeFog = siegeFogDraws && fogged({ draws: siegeFogDraws, masks: [] }).draws;
  const siegeFlames = siegeFlameDraws && fogged(siegeFlameDraws);
  const siegeEmitters = siegeEmitterSet && withEmitterMaps(siegeEmitterSet, loaded);
  const events = eachEvent((_, event) => withEmitterMaps(eventSets[event], loaded));
  const siegeWorn = <Value>(field: string, value: Value) =>
    detail.siege ? (worn(field, value) as Value | undefined) : undefined;
  const moreLights = settledMoreLights.status === 'fulfilled' ? settledMoreLights.value : null;
  const listedSiegeLights = {
    pointLights: siegeWorn(
      'pointLightsInSiege',
      skins?.pointLightsInSiege?.[hull ?? '']?.[faction ?? '']
    ),
    pointCones: siegeWorn(
      'pointConesInSiege',
      skins?.pointConesInSiege?.[hull ?? '']?.[faction ?? '']
    ),
    spotLights: siegeWorn(
      'spotLightsInSiege',
      skins?.spotLightsInSiege?.[hull ?? '']?.[faction ?? '']
    ),
    spotCones: siegeWorn(
      'spotConesInSiege',
      skins?.spotConesInSiege?.[hull ?? '']?.[faction ?? '']
    ),
  };
  const moreInSiege = detail.siege ? moreLights?.siege : undefined;
  const siegeLights = moreLights
    ? {
        pointLights: moreInSiege?.pointLights,
        pointCones: moreInSiege?.pointCones,
        spotLights: moreInSiege?.spotLights,
        spotCones: moreInSiege?.spotCones,
      }
    : listedSiegeLights;
  const wavesFrom = (table: WaveTable | undefined): LightWaves | undefined => {
    const waves = table?.looks?.[hull ?? '']?.[faction ?? ''];
    return waves && { ...waves, signals: table?.signals };
  };
  const listedLights: LightLists = {
    pointLights: worn('pointLights', skins?.pointLights?.[hull ?? '']?.[faction ?? '']),
    pointCones: worn('pointCones', skins?.pointCones?.[hull ?? '']?.[faction ?? '']),
    spotLights: worn('spotLights', skins?.spotLights?.[hull ?? '']?.[faction ?? '']),
    spotCones: worn('spotCones', skins?.spotCones?.[hull ?? '']?.[faction ?? '']),
    planeLights: worn('planeLights', skins?.planeLights?.[hull ?? '']?.[faction ?? '']),
    lightInners: worn('lightInners', skins?.lightInners?.[hull ?? '']?.[faction ?? '']),
    lightWaves: worn('lightWaves', wavesFrom(skins?.lightWaves)),
  };
  const {
    pointLights,
    pointCones,
    spotLights,
    spotCones,
    planeLights,
    lightInners,
    lightWaves,
  } = moreLights ?? listedLights;
  const riding = (await ridersEntry) as RiderLampSet | null;
  const siegeRiders = effectLoad.siege?.find((set) => set.group === 'riders') as
    | RiderLampSet
    | undefined;
  const listedSiegeWaves = siegeWorn('lightWavesInSiege', wavesFrom(skins?.lightWavesInSiege));
  const siege: SiegeLook = {
    effects: siegeEffects,
    fog: siegeFog,
    flames: siegeFlames,
    emitters: siegeEmitters,
    ...siegeLights,
    lightInners: moreLights
      ? (moreInSiege ?? moreLights).lightInners
      : (siegeWorn(
          'lightInnersInSiege',
          skins?.lightInnersInSiege?.[hull ?? '']?.[faction ?? '']
        ) ?? lightInners),
    lightWaves: moreLights ? (moreInSiege ?? moreLights).lightWaves : (listedSiegeWaves ?? lightWaves),
    ...riderLampsOf(siegeRiders),
  };
  const sieged =
    [siege.effects, siege.fog, siege.flames, siege.emitters].some((part) => part !== null) ||
    Object.values(siegeLights).some((part) => part !== undefined) ||
    siege.lightWaves !== lightWaves ||
    events.siege.emitters.length > 0;
  const foggy = new Set([
    ...emitterFiles(emitters),
    ...(warpEmitters ? emitterFiles(warpEmitters) : []),
    ...(siegeEmitters ? emitterFiles(siegeEmitters) : []),
    ...Object.values(events).flatMap(emitterFiles),
    ...(siegeFlames ? particleFiles(siegeFlames) : []),
    ...particleFiles({ draws: [...fog, ...(warpFog ?? []), ...(siegeFog ?? [])], masks: [] }),
    ...particleFiles(flames),
    ...(warpFlames ? particleFiles(warpFlames) : []),
  ]);
  for (const map of fogMaps.values()) if (map && !foggy.has(map)) map.close();
  const [dustNoise, heatNoise] = settledNoise.map(bitmap);
  const [sprite, shape, gradient, closeNoise, closeGradient] = settledBoosters.map(bitmap);
  const close =
    boosterEntry?.close && closeNoise && closeGradient
      ? { ...boosterEntry.close, noise: closeNoise, gradient: closeGradient }
      : null;
  const boosters =
    boosterEntry && sprite && shape && gradient
      ? { ...boosterEntry, sprite, shape, gradient, close }
      : null;
  if (!boosters) for (const map of [sprite, shape, gradient]) map?.close();
  if (!boosters?.close) for (const map of [closeNoise, closeGradient]) map?.close();
  const bannerMaps = settledBanners.flatMap((result) => bitmap(result) ?? []);
  const banners =
    bannerEntry && bannerMaps.length === bannerEntry.maps.length
      ? { ...bannerEntry, maps: bannerMaps }
      : null;
  if (!banners) for (const map of bannerMaps) map.close();
  const finishMaps = new Map(
    finishFiles.map((file, i) => [file, bitmap(settledFinishes[i]!)])
  );
  const finishSets = (finishEntry?.sets ?? []).map((set) => {
    if (!set) return null;
    const maps = set.maps.flatMap((file) => finishMaps.get(file) ?? []);
    return maps.length === set.maps.length ? { ...set, maps } : null;
  });
  const finished = new Set(finishSets.flatMap((set) => set?.maps ?? []));
  for (const map of finishMaps.values()) if (map && !finished.has(map)) map.close();
  const laid = (paint?.pattern ?? []).map((layer, i) => ({ ...layer, mask: bitmap(settledPattern[i]!) }));
  const firstLost = laid.findIndex(({ mask }) => mask === null);
  const kept = paint?.design && firstLost >= 0 ? laid.slice(0, firstLost) : laid;
  const pattern = kept.flatMap(({ mask, ...layer }) => (mask ? [{ ...layer, mask }] : []));
  for (const { mask } of laid) if (mask && !pattern.some((layer) => layer.mask === mask)) mask.close();
  const omitted: SkinDetail = {
    siege:
      !detail.siege &&
      (moreLights?.siege !== undefined ||
        SIEGE_KEYS.some(
          (key) => worn(key, siegeLook(skins, key, hull ?? '', faction ?? '')) !== undefined
        )),
    bends:
      !detail.bends &&
      [
        ...effectLoad.sets,
        ...(effectLoad.warp ?? []),
        ...(effectLoad.siege ?? []),
        ...(effectLoad.speed?.fast ?? []),
        ...(effectLoad.speed?.warp ?? []),
        ...(smartLights ? [smartLights] : []),
      ].some((set) => readDistortion(set.distortion) !== null),
  };
  return {
    omitted,
    sets,
    surfaces,
    normals,
    colors,
    areaRuns: skins?.areas?.[hull ?? ''] ?? null,
    areaLooks,
    noise: { dust: dustNoise ?? null, heat: heatNoise ?? null },
    finishes: finishEntry ? { sets: finishSets, runs: finishEntry.runs } : null,
    ...lookLoad.lit,
    engines: skins?.engines?.[hull ?? ''] ?? [],
    boosters,
    spotlights,
    banners,
    decals:
      atlas && decalEntry
        ? {
            atlas,
            items: decalEntry.items,
            surface: decalSurfaceMap,
            repeats: decalSurfaceMap ? decalSurface!.repeats : [],
          }
        : null,
    planes,
    planeTints: lookLoad.lit.planes.tints,
    haze: lookLoad.lit.haze.items,
    hazeTints: lookLoad.lit.haze.tints,
    glows,
    glowTints: lookLoad.lit.glows.tints,
    effects,
    smartLights: smart,
    warpLights,
    speed,
    flight: readFlight(skins?.flight?.[typeId]),
    fog,
    warpFog,
    flames,
    warpFlames,
    emitters,
    warpEmitters,
    siege: sieged ? siege : null,
    events,
    pointLights,
    pointCones,
    spotLights,
    spotCones,
    planeLights,
    lightInners,
    lightWaves,
    ...riderLampsOf(riding),
    opaques: await wantedOpaques,
    occlusion:
      shadingMap && shadedVertices !== null ? { map: shadingMap, vertices: shadedVertices } : null,
    pattern,
    design:
      paint?.design && firstLost >= 0
        ? { ...paint.design, missing: [...paint.design.missing, 'mask-unavailable'] }
        : (paint?.design ?? null),
  };
}

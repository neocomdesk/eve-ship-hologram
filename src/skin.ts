import { readEffectDraws, type EffectDraws, type EffectSet } from './effects.ts';
import { readBoosters, type Boosters } from './boosters.ts';
import { readFog, type FogDraw } from './fog.ts';
import type { GlowSet } from './glows.ts';
import type { MoveEntry } from './moves.ts';
import type { StanceEntry } from './stances.ts';
import type { SpinEntry } from './spins.ts';
import { readSpotlights, type SpotlightSet } from './spotlights.ts';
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
  pattern?: unknown;
  lightColors?: Rgb[];
}

export interface HullPattern {
  mask: string;
  rows: number[];
  clamp: boolean[];
  targets: number[];
  material: SkinMaterial | null;
  slot: number;
}

const PATTERN_ROWS = 9;
const isNumbers = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) && value.length === length && value.every(Number.isFinite);

export function hullPattern(rows: unknown, entry: unknown): HullPattern | null {
  if (!isNumbers(rows, PATTERN_ROWS) || !entry || typeof entry !== 'object') return null;
  const { mask, clamp, targets, material, slot } = entry as Record<string, unknown>;
  if (typeof mask !== 'string' || !isNumbers(targets, 4)) return null;
  if (!Array.isArray(clamp) || clamp.length !== 2) return null;
  const own = material && typeof material === 'object' ? (material as SkinMaterial) : null;
  if (!own && !isSlot(slot)) return null;
  return {
    mask,
    rows,
    clamp: clamp.map(Boolean),
    targets,
    material: own,
    slot: own ? -1 : (slot as number),
  };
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
    skin.occlusion?.map,
    skin.pattern?.map,
    ...skin.planes.flatMap((set) => set.maps),
    ...skin.glows.flatMap((set) => set.maps),
    ...skinEffects(skin).flatMap((set) => set.layers.flatMap((layer) => layer.maps)),
    ...skin.fog.flatMap((draw) => draw.maps),
    skin.boosters?.sprite,
    skin.boosters?.shape,
    skin.boosters?.gradient,
    ...skin.spotlights.flatMap((set) => [set.cone, set.glow]),
  ];
}

export function skinEffects(skin: Skin): readonly EffectDraws<ImageBitmap>[] {
  return skin.smartLights ? [...skin.effects, skin.smartLights] : skin.effects;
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

export interface Skin {
  sets: (ImageBitmap | null)[];
  surfaces: (ImageBitmap | null)[];
  normals: (ImageBitmap | null)[];
  colors: SkinColors;
  areaRuns: number[][] | null;
  spins: SpinEntry | null;
  moves: MoveEntry | null;
  engines: number[][];
  boosters: Boosters<ImageBitmap> | null;
  lights: Light[];
  lightTones: number[][] | null;
  cones: Cone[];
  spotlights: SpotlightSet<ImageBitmap>[];
  decals: { atlas: ImageBitmap; items: SkinDecal[] } | null;
  planes: PlaneSet<ImageBitmap>[];
  planeTints: number[][];
  glows: GlowSet<ImageBitmap>[];
  glowTints: number[][];
  effects: EffectSet<ImageBitmap>[];
  smartLights: EffectDraws<ImageBitmap> | null;
  fog: FogDraw<ImageBitmap>[];
  pointLights: unknown;
  pointCones: unknown;
  occlusion: { map: ImageBitmap; vertices: number } | null;
  pattern: (HullPattern & { map: ImageBitmap }) | null;
}

interface SkinIndex {
  types: Record<string, [hull: string, faction: string]>;
  hulls: Record<string, (string | null)[]>;
  engines?: Record<string, number[][]>;
  boosters?: Record<string, unknown>;
  boosterLooks?: unknown;
  lights?: Record<string, Light[]>;
  lightTones?: Record<string, number[][]>;
  cones?: Record<string, Cone[]>;
  normals?: Record<string, string>;
  surfaces?: Record<string, string>;
  areas?: Record<string, number[][]>;
  spins?: Record<string, SpinEntry>;
  moves?: Record<string, MoveEntry>;
  stances?: Record<string, string>;
  warps?: Record<string, string>;
  decals?: Record<string, { file: string; items: SkinDecal[] }>;
  planes?: Record<string, PlaneSet<string>[]>;
  planeTints?: Record<string, number[][]>;
  glows?: Record<string, GlowSet<string>[]>;
  glowTints?: Record<string, number[][]>;
  effectSets?: Record<string, string>;
  spotlights?: Record<string, string>;
  pointLights?: Record<string, Record<string, unknown>>;
  pointCones?: Record<string, Record<string, unknown>>;
  smartLights?: Record<string, Record<string, unknown>>;
  fog?: Record<string, Record<string, unknown>>;
  occlusion?: Record<string, { file?: unknown; vertices?: unknown }>;
  factions: Record<string, SkinColors>;
  turrets?: Record<string, string>;
  turretIndex?: string;
  patterns?: Record<string, unknown>;
}

export interface SkinSource {
  base: string;
  index(): Promise<SkinIndex | null>;
}

async function readIndex(base: string): Promise<SkinIndex | null> {
  const response = await fetch(`${base}skins.json`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`skins.json: ${response.status}`);
  const type = response.headers.get('content-type') ?? '';
  return type.includes('json') ? ((await response.json()) as SkinIndex) : null;
}

export function skinSource(base: string): SkinSource {
  let index: Promise<SkinIndex | null> | null = null;
  return {
    base,
    index() {
      index ??= readIndex(base).catch((error: unknown) => {
        index = null;
        throw error;
      });
      return index;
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

type ClipFolder = 'stances' | 'warps';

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
  const response = await fetch(`${source.base}${folder}/${file}.json`, { signal });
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
  particles = true
): Promise<Skin | null> {
  const skins = await source.index();
  const [hull, faction] = skins?.types[typeId] ?? [];
  const own = `${hull}__${faction}`;
  const names = hull === undefined ? undefined : (skins?.hulls[own] ?? skins?.hulls[hull]);
  const colors = faction === undefined ? undefined : skins?.factions[faction];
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
          createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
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
  const normalFiles = skins?.normals ?? {};
  const wanted = names.map((name) => (name === null ? null : image(name)));
  const optional = (files: Record<string, string>) =>
    names.map((name) => {
      const file = name === null ? undefined : files[name];
      if (file === undefined) return null;
      return orNull(image(file));
    });
  const wantedNormals = optional(normalFiles);
  const wantedSurfaces = optional(skins?.surfaces ?? {});
  const decalEntry = skins?.decals?.[own];
  const wantedDecals = decalEntry
    ? orNull(
        fetch(`${source.base}decals/${decalEntry.file}.webp`, { signal })
          .then((response) => (response.ok ? response.blob() : null))
          .then((blob) =>
            blob
              ? createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
              : null
          )
      )
    : Promise.resolve(null);
  const shading = skins?.occlusion?.[hull ?? ''];
  const shadingFile = typeof shading?.file === 'string' ? shading.file : null;
  const shadedVertices = typeof shading?.vertices === 'number' ? shading.vertices : null;
  const wantedOcclusion =
    shadingFile !== null && shadedVertices !== null
      ? orNull(image(shadingFile, 'occlusion'))
      : Promise.resolve(null);
  const planeTints = skins?.planeTints?.[own];
  const planeSets = planeTints ? (skins?.planes?.[hull ?? ''] ?? []) : [];
  const glowTints = skins?.glowTints?.[own];
  const glowSets = glowTints ? (skins?.glows?.[hull ?? ''] ?? []) : [];
  const pattern = hullPattern(skins?.patterns?.[hull ?? ''], colors.pattern);
  const planeFiles = [
    ...new Set([
      ...[...planeSets, ...glowSets].flatMap((set) => set.maps),
      ...(pattern ? [pattern.mask] : []),
    ]),
  ];
  const wantedPlanes = planeFiles.map((file) => orNull(image(file, 'planes')));
  const smartLights = readEffectDraws(skins?.smartLights?.[hull ?? '']?.[faction ?? '']);
  const fogDraws = particles ? readFog(skins?.fog?.[hull ?? '']?.[faction ?? '']) : [];
  const fogFiles = [...new Set(fogDraws.flatMap((draw) => draw.maps))];
  const wantedFog = fogFiles.map((file) => orNull(image(file, 'effects')));
  const boosterEntry = readBoosters(skins?.boosters?.[hull ?? ''], skins?.boosterLooks, faction);
  const wantedBoosters = boosterEntry
    ? [boosterEntry.sprite, boosterEntry.shape, boosterEntry.gradient].map((file) =>
        orNull(image(file, 'effects'))
      )
    : [];
  const setsFile = skins?.effectSets?.[own];
  const hullSets =
    setsFile === undefined
      ? Promise.resolve(null)
      : orNull(
          fetch(`${source.base}effects/${setsFile}.json`, { signal }).then((response) =>
            response.ok ? (response.json() as Promise<EffectSet<string>[]>) : null
          )
        );
  const wantedEffects = hullSets.then(async (loaded) => {
    const sets = loaded ?? [];
    const files = [
      ...new Set(
        [...sets, ...(smartLights ? [smartLights] : [])].flatMap((set) =>
          set.layers.flatMap((layer) => layer.maps)
        )
      ),
    ];
    const settled = await Promise.allSettled(files.map((file) => orNull(image(file, 'effects'))));
    return { sets, files, settled };
  });
  const spotlightFile = skins?.spotlights?.[own];
  const spotlightSets =
    spotlightFile === undefined
      ? Promise.resolve([])
      : orNull(
          fetch(`${source.base}effects/${spotlightFile}.json`, { signal }).then((response) =>
            response.ok ? (response.json() as Promise<unknown>) : null
          )
        ).then(readSpotlights);
  const wantedSpotlights = spotlightSets.then(async (sets) => {
    const files = [...new Set(sets.flatMap((set) => [set.cone, set.glow]))];
    const settled = await Promise.allSettled(files.map((file) => orNull(image(file, 'effects'))));
    return { sets, files, settled };
  });
  const [
    settled,
    settledNormals,
    settledSurfaces,
    [settledAtlas],
    settledPlanes,
    [settledEffectSets],
    [settledOcclusion],
    settledFog,
    settledBoosters,
    [settledSpotlightSets],
  ] = await Promise.all([
    Promise.allSettled(wanted),
    Promise.allSettled(wantedNormals),
    Promise.allSettled(wantedSurfaces),
    Promise.allSettled([wantedDecals]),
    Promise.allSettled(wantedPlanes),
    Promise.allSettled([wantedEffects]),
    Promise.allSettled([wantedOcclusion]),
    Promise.allSettled(wantedFog),
    Promise.allSettled(wantedBoosters),
    Promise.allSettled([wantedSpotlights]),
  ]);
  const effectLoad =
    settledEffectSets.status === 'fulfilled'
      ? settledEffectSets.value
      : { sets: [], files: [], settled: [] };
  const spotlightLoad =
    settledSpotlightSets.status === 'fulfilled'
      ? settledSpotlightSets.value
      : { sets: [], files: [], settled: [] };
  const all = [
    ...spotlightLoad.settled,
    ...settled,
    ...settledNormals,
    ...settledSurfaces,
    settledAtlas,
    ...settledPlanes,
    ...effectLoad.settled,
    settledOcclusion,
    ...settledFog,
    ...settledBoosters,
  ];
  const failed = [...all, settledEffectSets, settledSpotlightSets].find(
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
  const shadingMap = bitmap(settledOcclusion);
  const planeMaps = new Map(planeFiles.map((file, i) => [file, bitmap(settledPlanes[i]!)]));
  const mapped = <Mapped extends { maps: string[] }>(sets: Mapped[]) =>
    sets.flatMap((set) => {
      const maps = set.maps.flatMap((file) => planeMaps.get(file) ?? []);
      return maps.length === set.maps.length ? [{ ...set, maps }] : [];
    });
  const planes = mapped(planeSets);
  const glows = mapped(glowSets);
  const patternMap = pattern ? (planeMaps.get(pattern.mask) ?? null) : null;
  const shown = new Set([
    ...[...planes, ...glows].flatMap((set) => set.maps),
    ...(patternMap ? [patternMap] : []),
  ]);
  for (const map of planeMaps.values()) if (map && !shown.has(map)) map.close();
  const effectMaps = new Map(
    effectLoad.files.map((file, i) => [file, bitmap(effectLoad.settled[i]!)])
  );
  const drawn = (set: EffectDraws<string>) =>
    set.layers.flatMap((layer) => {
      const maps = layer.maps.flatMap((file) => effectMaps.get(file) ?? []);
      return maps.length === layer.maps.length ? [{ ...layer, maps }] : [];
    });
  const effects = effectLoad.sets.map((set) => ({ ...set, layers: drawn(set) }));
  const smart = smartLights ? { ...smartLights, layers: drawn(smartLights) } : null;
  const lit = new Set(
    [...effects, ...(smart ? [smart] : [])].flatMap((set) =>
      set.layers.flatMap((layer) => layer.maps)
    )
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
  const fog = fogDraws.flatMap((draw) => {
    const [flipbook, ramp] = draw.maps.map((file) => fogMaps.get(file) ?? null);
    return flipbook && ramp
      ? [{ ...draw, maps: [flipbook, ramp] as [ImageBitmap, ImageBitmap] }]
      : [];
  });
  const foggy = new Set(fog.flatMap((draw) => draw.maps));
  for (const map of fogMaps.values()) if (map && !foggy.has(map)) map.close();
  const [sprite, shape, gradient] = settledBoosters.map(bitmap);
  const boosters =
    boosterEntry && sprite && shape && gradient
      ? { ...boosterEntry, sprite, shape, gradient }
      : null;
  if (!boosters) for (const map of [sprite, shape, gradient]) map?.close();
  return {
    sets,
    surfaces,
    normals,
    colors,
    areaRuns: skins?.areas?.[hull ?? ''] ?? null,
    spins: skins?.spins?.[hull ?? ''] ?? null,
    moves: skins?.moves?.[hull ?? ''] ?? null,
    engines: skins?.engines?.[hull ?? ''] ?? [],
    boosters,
    lights: skins?.lights?.[hull ?? ''] ?? [],
    lightTones: skins?.lightTones?.[hull ?? ''] ?? null,
    cones: skins?.cones?.[hull ?? ''] ?? [],
    spotlights,
    decals: atlas && decalEntry ? { atlas, items: decalEntry.items } : null,
    planes,
    planeTints: planeTints ?? [],
    glows,
    glowTints: glowTints ?? [],
    effects,
    smartLights: smart,
    fog,
    pointLights: skins?.pointLights?.[hull ?? '']?.[faction ?? ''],
    pointCones: skins?.pointCones?.[hull ?? '']?.[faction ?? ''],
    occlusion:
      shadingMap && shadedVertices !== null ? { map: shadingMap, vertices: shadedVertices } : null,
    pattern: pattern && patternMap ? { ...pattern, map: patternMap } : null,
  };
}

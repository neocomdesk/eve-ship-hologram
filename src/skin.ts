import {
  layerMaps,
  layersOf,
  readEffectDraws,
  type EffectDraws,
  type EffectLayer,
  type EffectSet,
} from './effects.ts';
import { readBoosters, type Boosters } from './boosters.ts';
import { particleFiles, readFlames, readFog, type FogDraw, type Particles } from './fog.ts';
import { emitterFiles, readEmitters, withEmitterMaps, type EmitterSet } from './emitters.ts';
import type { GlowSet } from './glows.ts';
import type { MoveEntry } from './moves.ts';
import type { StanceEntry } from './stances.ts';
import type { SpinEntry } from './spins.ts';
import { readLookLights, wornLights, type HullLights } from './lookLights.ts';
import { readSpotlights, type SpotlightSet } from './spotlights.ts';
import { fixedColors, fixedEffect } from './materialFixes.ts';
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
    ...skin.planes.flatMap((set) => set.maps),
    ...skin.glows.flatMap((set) => set.maps),
    ...skinEffects(skin).flatMap((set) => layersOf(set).flatMap(layerMaps)),
    ...particleFiles({ draws: skin.fog, masks: [] }),
    ...particleFiles({ draws: skin.warpFog ?? [], masks: [] }),
    ...particleFiles(skin.flames),
    ...(skin.warpFlames ? particleFiles(skin.warpFlames) : []),
    ...emitterFiles(skin.emitters),
    ...(skin.warpEmitters ? emitterFiles(skin.warpEmitters) : []),
    skin.boosters?.sprite,
    skin.boosters?.shape,
    skin.boosters?.gradient,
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

export function skinEffects(skin: Skin): readonly EffectDraws<ImageBitmap>[] {
  const smart = skin.smartLights ? [skin.smartLights] : [];
  if (skin.warpLights === null) return [...skin.effects, ...smart];
  const atRest = (set: EffectDraws<ImageBitmap>) => ({ ...set, warp: 1 });
  return [
    ...skin.effects.map((set) => (set.group === SMART_GROUP ? atRest(set) : set)),
    ...smart.map(atRest),
    ...skin.warpLights.map((set) => ({ ...set, warp: 2 })),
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

export interface Skin {
  sets: (ImageBitmap | null)[];
  surfaces: (ImageBitmap | null)[];
  normals: (ImageBitmap | null)[];
  colors: SkinColors;
  areaRuns: number[][] | null;
  finishes: Finishes<ImageBitmap> | null;
  spins: SpinEntry | null;
  moves: MoveEntry | null;
  engines: number[][];
  boosters: Boosters<ImageBitmap> | null;
  lights: Light[];
  lightTones: number[][] | null;
  cones: Cone[];
  spotlights: SpotlightSet<ImageBitmap>[];
  decals: {
    atlas: ImageBitmap;
    items: SkinDecal[];
    surface: ImageBitmap | null;
    repeats: number[];
  } | null;
  planes: PlaneSet<ImageBitmap>[];
  planeTints: number[][];
  glows: GlowSet<ImageBitmap>[];
  glowTints: number[][];
  effects: EffectSet<ImageBitmap>[];
  smartLights: EffectDraws<ImageBitmap> | null;
  warpLights: EffectSet<ImageBitmap>[] | null;
  fog: FogDraw<ImageBitmap>[];
  warpFog: FogDraw<ImageBitmap>[] | null;
  flames: Particles<ImageBitmap>;
  warpFlames: Particles<ImageBitmap> | null;
  emitters: EmitterSet<ImageBitmap>;
  warpEmitters: EmitterSet<ImageBitmap> | null;
  pointLights: unknown;
  pointCones: unknown;
  spotLights: unknown;
  planeLights: unknown;
  riderLamps: unknown;
  occlusion: { map: ImageBitmap; vertices: number } | null;
  pattern: PatternLayer<ImageBitmap>[];
  opaques: PlacedTurrets[];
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
  finishes?: Record<string, Finishes<string>>;
  spins?: Record<string, SpinEntry>;
  moves?: Record<string, MoveEntry>;
  stances?: Record<string, string>;
  warps?: Record<string, string>;
  siege?: Record<string, string>;
  decals?: Record<string, { file: string; items: SkinDecal[] }>;
  decalSurfaces?: Record<string, { file: string; repeats: number[] }>;
  planes?: Record<string, PlaneSet<string>[]>;
  planeTints?: Record<string, number[][]>;
  glows?: Record<string, GlowSet<string>[]>;
  glowTints?: Record<string, number[][]>;
  effectSets?: Record<string, string>;
  hullEffects?: Record<string, string>;
  riderSets?: Record<string, string>;
  moreEffects?: Record<string, string>;
  smartLightsInWarp?: Record<string, string>;
  spotlights?: Record<string, string>;
  lookLights?: Record<string, string>;
  pointLights?: Record<string, Record<string, unknown>>;
  pointCones?: Record<string, Record<string, unknown>>;
  spotLights?: Record<string, Record<string, unknown>>;
  planeLights?: Record<string, Record<string, unknown>>;
  smartLights?: Record<string, Record<string, unknown>>;
  fog?: Record<string, Record<string, unknown>>;
  fogInWarp?: Record<string, Record<string, unknown>>;
  flames?: Record<string, Record<string, unknown>>;
  flamesInWarp?: Record<string, Record<string, unknown>>;
  emitters?: Record<string, Record<string, unknown>>;
  emittersInWarp?: Record<string, Record<string, unknown>>;
  occlusion?: Record<string, { file?: unknown; vertices?: unknown }>;
  factions: Record<string, SkinColors>;
  turrets?: Record<string, string>;
  turretIndex?: string;
  subsystems?: Subsystems;
  opaqueParts?: Record<string, Record<string, string>>;
  paints?: string;
  blockedMaterials?: Record<string, Record<string, number>>;
}

export interface SkinSource {
  base: string;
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
  paint: Paint | null = null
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
    cones: skins?.cones?.[hull ?? ''] ?? [],
    spins: skins?.spins?.[hull ?? ''] ?? null,
    moves: skins?.moves?.[hull ?? ''] ?? null,
    planes: painted(skins?.planes?.[hull ?? ''], worn('planeTints', skins?.planeTints?.[own])),
    glows: painted(skins?.glows?.[hull ?? ''], worn('glowTints', skins?.glowTints?.[own])),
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
  const fogDraws = particles ? readFog(skins?.fog?.[hull ?? '']?.[faction ?? '']) : [];
  const warpFogEntry = particles ? skins?.fogInWarp?.[hull ?? '']?.[faction ?? ''] : undefined;
  const warpFogDraws = warpFogEntry === undefined ? null : readFog(warpFogEntry);
  const flameDraws = particles
    ? readFlames(skins?.flames?.[hull ?? '']?.[faction ?? ''])
    : { draws: [], masks: [] };
  const warpFlameEntry = particles ? skins?.flamesInWarp?.[hull ?? '']?.[faction ?? ''] : undefined;
  const warpFlameDraws = warpFlameEntry === undefined ? null : readFlames(warpFlameEntry);
  const emitterSet = readEmitters(
    particles ? skins?.emitters?.[hull ?? '']?.[faction ?? ''] : undefined
  );
  const warpEmitterEntry = particles
    ? skins?.emittersInWarp?.[hull ?? '']?.[faction ?? '']
    : undefined;
  const warpEmitterSet = warpEmitterEntry === undefined ? null : readEmitters(warpEmitterEntry);
  const fogFiles = [
    ...new Set([
      ...particleFiles({
        draws: [...fogDraws, ...(warpFogDraws ?? [])],
        masks: [],
      }),
      ...particleFiles(flameDraws),
      ...(warpFlameDraws ? particleFiles(warpFlameDraws) : []),
      ...emitterFiles(emitterSet),
      ...(warpEmitterSet ? emitterFiles(warpEmitterSet) : []),
    ]),
  ];
  const wantedFog = fogFiles.map((file) => orNull(image(file, 'effects')));
  const boosterEntry = readBoosters(skins?.boosters?.[hull ?? ''], skins?.boosterLooks, faction);
  const wantedBoosters = boosterEntry
    ? [boosterEntry.sprite, boosterEntry.shape, boosterEntry.gradient].map((file) =>
        orNull(image(file, 'effects'))
      )
    : [];
  const hullSets = effectFile<EffectSet<string>[]>(worn('effectSets', skins?.effectSets?.[own]));
  const moreSets = effectFile<EffectSet<string>[]>(worn('moreEffects', skins?.moreEffects?.[own]));
  const warpSets = effectFile<EffectSet<string>[]>(
    worn('smartLightsInWarp', skins?.smartLightsInWarp?.[own])
  );
  const areaSets = effectFile<EffectSet<string>[]>(skins?.hullEffects?.[hull ?? '']);
  const ridersEntry = effectFile(worn('riderSets', skins?.riderSets?.[own]));
  const riders = ridersEntry.then(readEffectDraws);
  const wantedEffects = Promise.all([hullSets, riders, moreSets, warpSets, areaSets]).then(
    async ([loaded, ridden, more, warp, areas]) => {
      const sets: EffectSet<string>[] = [
        ...(loaded ?? []),
        ...(more ?? []),
        ...(areas ?? []),
        ...(ridden ? [{ ...ridden, group: 'riders' }] : []),
      ];
      const files = [
        ...new Set(
          [...sets, ...(warp ?? []), ...(smartLights ? [smartLights] : [])].flatMap((set) =>
            layersOf(set).flatMap(layerMaps)
          )
        ),
      ];
      const settled = await Promise.allSettled(files.map((file) => orNull(image(file, 'effects'))));
      return { sets, warp, files, settled };
    }
  );
  const spotlightSets = effectFile(worn('spotlights', skins?.spotlights?.[own])).then(
    readSpotlights
  );
  const wantedSpotlights = spotlightSets.then(async (sets) => {
    const files = [...new Set(sets.flatMap((set) => [set.cone, set.glow]))];
    const settled = await Promise.allSettled(files.map((file) => orNull(image(file, 'effects'))));
    return { sets, files, settled };
  });
  const wantedPattern = (paint?.pattern ?? []).map((layer) => orNull(image(layer.mask, 'planes')));
  const finishEntry = skins?.finishes?.[hull ?? ''];
  const wantedFinishes = (finishEntry?.sets ?? []).map((set) =>
    Promise.all((set?.maps ?? []).map((file) => orNull(image(file, 'planes'))))
  );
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
    settledFinishes,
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
    Promise.allSettled(wantedFinishes),
  ]);
  const effectLoad =
    settledEffectSets.status === 'fulfilled'
      ? settledEffectSets.value
      : { sets: [], warp: null, files: [], settled: [] };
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
  ];
  const failed = [...all, settledEffectSets, settledSpotlightSets, settledLook].find(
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
    layers.flatMap(({ second, glass, ...layer }) => {
      const maps = found(layer.maps);
      const more = second && found(second.maps);
      const shine = glass && found(glass.maps);
      if (!maps || more === null || shine === null) return [];
      return [
        {
          ...layer,
          maps,
          ...(second ? { second: { ...second, maps: more! } } : {}),
          ...(glass ? { glass: { ...glass, maps: shine! } } : {}),
        },
      ];
    });
  const drawn = <Set extends EffectDraws<string>>(set: Set) => ({
    ...set,
    layers: withMaps(set.layers),
    alphaLayers: withMaps(set.alphaLayers ?? []),
    moreLayers: withMaps(set.moreLayers ?? []),
  });
  const effects = effectLoad.sets.map(drawn);
  const warpLights = effectLoad.warp?.map(drawn) ?? null;
  const smart = smartLights ? drawn(smartLights) : null;
  const lit = new Set(
    [...effects, ...(warpLights ?? []), ...(smart ? [smart] : [])].flatMap((set) =>
      layersOf(set).flatMap(layerMaps)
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
  const foggy = new Set([
    ...emitterFiles(emitters),
    ...(warpEmitters ? emitterFiles(warpEmitters) : []),
    ...particleFiles({ draws: [...fog, ...(warpFog ?? [])], masks: [] }),
    ...particleFiles(flames),
    ...(warpFlames ? particleFiles(warpFlames) : []),
  ]);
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
    finishes: finishEntry
      ? {
          sets: finishEntry.sets.map((set, i) => {
            const settled = settledFinishes[i]!;
            const maps = settled.status === 'fulfilled' ? settled.value : [];
            return set && maps.every((map) => map !== null) ? { ...set, maps } : null;
          }),
          runs: finishEntry.runs,
        }
      : null,
    ...lookLoad.lit,
    engines: skins?.engines?.[hull ?? ''] ?? [],
    boosters,
    spotlights,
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
    glows,
    glowTints: lookLoad.lit.glows.tints,
    effects,
    smartLights: smart,
    warpLights,
    fog,
    warpFog,
    flames,
    warpFlames,
    emitters,
    warpEmitters,
    pointLights: worn('pointLights', skins?.pointLights?.[hull ?? '']?.[faction ?? '']),
    pointCones: worn('pointCones', skins?.pointCones?.[hull ?? '']?.[faction ?? '']),
    spotLights: worn('spotLights', skins?.spotLights?.[hull ?? '']?.[faction ?? '']),
    planeLights: worn('planeLights', skins?.planeLights?.[hull ?? '']?.[faction ?? '']),
    riderLamps: ((await ridersEntry) as { lamps?: unknown } | null)?.lamps ?? null,
    opaques: await wantedOpaques,
    occlusion:
      shadingMap && shadedVertices !== null ? { map: shadingMap, vertices: shadedVertices } : null,
    pattern: (paint?.pattern ?? []).flatMap((layer, i) => {
      const mask = bitmap(settledPattern[i]!);
      return mask ? [{ ...layer, mask }] : [];
    }),
  };
}

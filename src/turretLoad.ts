import { unpackHull, type Hull } from './hull.ts';
import type { SiegeEntry } from './siege.ts';
import type { SkinSource } from './skin.ts';
import {
  fittedMounts,
  isMount,
  isSubsystemOf,
  packMounts,
  turretPlacements,
  type HighSlots,
  type PackedMounts,
  type SubsystemEntry,
  type TurretIndex,
  type TurretModel,
  type TurretMounts,
} from './turrets.ts';

export interface LoadedTurret {
  mesh: Hull;
  maps: [skin: ImageBitmap, surface: ImageBitmap | null, normal: ImageBitmap | null];
  clip: number;
  pose: unknown;
}

export interface PlacedTurrets {
  turret: LoadedTurret;
  mounts: PackedMounts;
}

const NO_CLIP = -1e9;
const indexes = new WeakMap<SkinSource, Promise<TurretIndex | null>>();

async function json<Loaded>(url: string, signal?: AbortSignal): Promise<Loaded | null> {
  const response = await fetch(url, { signal });
  return response.ok ? ((await response.json()) as Loaded) : null;
}

async function bitmap(url: string, signal: AbortSignal): Promise<ImageBitmap> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return createImageBitmap(await response.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
}

function turretIndex(source: SkinSource): Promise<TurretIndex | null> {
  let loading = indexes.get(source);
  if (!loading) {
    loading = source.index().then(async (skins) => {
      const file = skins?.turretIndex;
      if (typeof file !== 'string') return null;
      const found = await json<TurretIndex>(`${source.base}turrets/${file}.json`);
      return found && typeof found.types === 'object' && Array.isArray(found.models) ? found : null;
    });
    const forget = () => {
      if (indexes.get(source) === loading) indexes.delete(source);
    };
    loading.then((found) => found ?? forget(), forget);
    indexes.set(source, loading);
  }
  return loading;
}

export async function loadModel(
  base: string,
  model: TurretIndex['models'][number],
  signal: AbortSignal
): Promise<LoadedTurret> {
  const response = await fetch(`${base}turrets/${model.mesh}.hull`, { signal });
  if (!response.ok) throw new Error(`${model.mesh}: ${response.status}`);
  const packed = response.body!.pipeThrough(new DecompressionStream('gzip'));
  const mesh = unpackHull(await new Response(packed).arrayBuffer());
  const optional = (file: string | undefined) =>
    file ? bitmap(`${base}sets/${file}.webp`, signal).catch(() => null) : Promise.resolve(null);
  const [skin, surface, normal, pose] = await Promise.allSettled([
    bitmap(`${base}sets/${model.set}.webp`, signal),
    optional(model.surface),
    optional(model.normal),
    typeof model.pose === 'string'
      ? json<unknown>(`${base}turrets/${model.pose}.json`, signal)
      : null,
  ]);
  const ready = (map: PromiseSettledResult<ImageBitmap | null>) =>
    map.status === 'fulfilled' ? map.value : null;
  if (skin.status === 'rejected') {
    ready(surface)?.close();
    ready(normal)?.close();
    throw skin.reason;
  }
  return {
    mesh,
    maps: [skin.value, ready(surface), ready(normal)],
    clip: typeof model.clip === 'number' ? model.clip : NO_CLIP,
    pose: pose.status === 'fulfilled' ? pose.value : null,
  };
}

export function turretLoader(source: SkinSource, typeId: number, signal: AbortSignal) {
  let mounts: Promise<TurretMounts | null> | null = null;
  const entries = new Map<string, Promise<SubsystemEntry | null>>();
  const models = new Map<number, Promise<LoadedTurret | null>>();
  const hullOf = async () => {
    const skins = await source.index();
    const [hull] = skins?.types[typeId] ?? [];
    return { skins, hull };
  };
  const hullMounts = async () => {
    const { skins, hull } = await hullOf();
    const siege = hull === undefined ? undefined : skins?.siege?.[hull];
    const sieged =
      typeof siege === 'string'
        ? await json<SiegeEntry>(`${source.base}siege/${siege}.json`, signal).catch(() => null)
        : null;
    if (sieged?.mounts) return sieged.mounts as TurretMounts;
    const file = hull === undefined ? undefined : skins?.turrets?.[hull];
    return typeof file === 'string'
      ? json<TurretMounts>(`${source.base}turrets/${file}.json`, signal)
      : null;
  };
  const subsystemMounts = async (fitted: ReadonlyArray<number>) => {
    const { skins, hull } = await hullOf();
    const known = skins?.subsystems;
    if (hull === undefined || !known || typeof known.types !== 'object') return undefined;
    if (
      !Object.values(known.types).some(
        (name) => typeof name === 'string' && isSubsystemOf(hull, name)
      )
    )
      return undefined;
    const names = fitted.flatMap((id) => known.types[id] ?? []);
    const loaded = new Map<string, SubsystemEntry>();
    await Promise.all(
      names.map(async (name) => {
        const file = known.hulls?.[name];
        if (typeof file !== 'string') return;
        let entry = entries.get(name);
        if (!entry) {
          entry = json<SubsystemEntry>(`${source.base}turrets/${file}.json`, signal).catch(
            () => null
          );
          entries.set(name, entry);
        }
        const found = await entry;
        if (found && typeof found.mounts === 'object') loaded.set(name, found);
      })
    );
    return fittedMounts(hull, names, loaded);
  };
  return async (
    slots: HighSlots,
    subsystems: ReadonlyArray<number> = []
  ): Promise<PlacedTurrets[]> => {
    if (!slots.some((slot) => typeof slot === 'number')) return [];
    const index = await turretIndex(source);
    mounts ??= hullMounts().catch(() => null);
    const found = (await subsystemMounts(subsystems).catch(() => null)) ?? (await mounts);
    if (!index || !found) return [];
    const placed = turretPlacements(slots, index, found);
    const loaded = await Promise.all(
      [...placed].map(async ([model, rows]) => {
        let turret = models.get(model);
        if (!turret) {
          turret = loadModel(source.base, index.models[model]!, signal).catch(() => null);
          models.set(model, turret);
        }
        const ready = await turret;
        return ready ? [{ turret: ready, mounts: packMounts(rows) }] : [];
      })
    );
    return loaded.flat();
  };
}

const isSolid = (value: unknown): value is TurretModel & { mounts: number[][] } => {
  const entry = value as Partial<TurretModel & { mounts: unknown }> | null;
  return (
    typeof entry === 'object' &&
    entry !== null &&
    typeof entry.mesh === 'string' &&
    typeof entry.set === 'string' &&
    Array.isArray(entry.mounts) &&
    entry.mounts.every(isMount)
  );
};

export async function loadOpaques(
  base: string,
  file: string | undefined,
  signal: AbortSignal
): Promise<PlacedTurrets[]> {
  if (typeof file !== 'string') return [];
  const entries = await json<unknown>(`${base}turrets/${file}.json`, signal).catch(() => null);
  if (!Array.isArray(entries)) return [];
  const placed = await Promise.all(
    entries.map(async (entry) => {
      if (!isSolid(entry)) return [];
      const turret = await loadModel(base, entry, signal).catch(() => null);
      return turret ? [{ turret, mounts: packMounts(entry.mounts) }] : [];
    })
  );
  return placed.flat();
}

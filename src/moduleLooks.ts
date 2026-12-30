import { readShipBeam, type ShipBeam } from './beam.ts';
import { knownModules, type KnownModule } from './moduleKinds.ts';
import {
  SHIELD_CONSTANTS,
  VOLUME_CONSTANTS,
} from './moduleShaderNames.ts';
import { cloakMaps, readCloak, withCloakTextures, type CloakLook } from './cloak.ts';
import { texturesOf, type EffectDraws } from './effects.ts';
import { readPlayed, withTextures, type Played } from './played.ts';
import type { SkinSource } from './skin.ts';
import { bitmap, json, turretIndex } from './turretLoad.ts';
import type { LookCurve } from './weapon.ts';

export interface LookPart {
  constants: number[][];
  maps: ImageBitmap[];
}

export type ModuleLook =
  | ({ kind: 'shield'; shape: number[] } & LookPart)
  | { kind: 'overlay'; length: number; layers: (LookPart & { curves: LookCurve[] })[] }
  | ({ kind: 'burst' } & Played<ImageBitmap>)
  | ({ kind: 'beam'; draws: EffectDraws<ImageBitmap> } & ShipBeam)
  | ({ kind: 'cloak' } & CloakLook<ImageBitmap>);

export interface ActiveModule {
  id: number;
  kind: KnownModule['kind'];
  cycle: number;
  look: ModuleLook | null;
}

interface StoredPart {
  constants: number[][];
  maps: string[];
}

const SHAPE_NUMBERS = 7;
const MAPS = 2;

const numbers = (value: unknown, count: number): value is number[] =>
  Array.isArray(value) && value.length === count && value.every(Number.isFinite);

const isPart = (part: Partial<StoredPart> | undefined, constants: number): part is StoredPart =>
  Array.isArray(part?.constants) &&
  part.constants.length === constants &&
  part.constants.every((row) => numbers(row, 4)) &&
  Array.isArray(part.maps) &&
  part.maps.length === MAPS &&
  part.maps.every((map) => typeof map === 'string');

interface StoredTank {
  races?: Record<string, { shield?: StoredPart }>;
  shapes?: Record<string, number[]>;
  ships?: Record<string, [hull: string, race: string]>;
}

interface StoredOverlay {
  length?: number;
  layers?: (StoredPart & { curves: LookCurve[] })[];
}

export function moduleLoader(source: SkinSource, typeId: number, signal: AbortSignal) {
  const { base } = source;
  const maps = new Map<string, Promise<ImageBitmap>>();
  const looks = new Map<string, Promise<ModuleLook | null>>();
  const kept = <Loaded>(
    known: Map<string, Promise<Loaded>>,
    name: string,
    load: () => Promise<Loaded>
  ) => {
    let loading = known.get(name);
    if (!loading) {
      loading = load();
      loading.catch(() => known.delete(name));
      known.set(name, loading);
    }
    return loading;
  };
  const mapOf = (file: string) =>
    kept(maps, file, () => bitmap(`${base}effects/${file}.webp`, signal));
  const withMaps = async <Part extends StoredPart>(part: Part) => ({
    ...part,
    maps: await Promise.all(part.maps.map(mapOf)),
  });
  signal.addEventListener('abort', () => {
    for (const loading of maps.values())
      loading.then(
        (map) => map.close(),
        () => undefined
      );
  });

  const readShield = async (file: string): Promise<ModuleLook | null> => {
    const [tank, skins] = await Promise.all([
      json<StoredTank>(`${base}modules/${file}.json`, signal),
      source.index(),
    ]);
    const [hull, race] = tank?.ships?.[typeId] ?? [];
    const drawn = skins?.types[typeId]?.[0] ?? '';
    const part = race === undefined ? undefined : tank?.races?.[race]?.shield;
    const shape = skins?.shapes?.[drawn] ?? tank?.shapes?.[hull ?? ''];
    if (!isPart(part, SHIELD_CONSTANTS.length) || !numbers(shape, SHAPE_NUMBERS)) return null;
    return { kind: 'shield', shape, ...(await withMaps(part)) };
  };
  const loadedDraws = async (draws: EffectDraws<string>) => {
    const files = [...new Set(texturesOf(draws))];
    const loaded = await Promise.all(files.map(async (map) => [map, await mapOf(map)] as const));
    return withTextures(draws, new Map(loaded));
  };
  const readBurst = async (stored: StoredOverlay): Promise<ModuleLook | null> => {
    const burst = readPlayed(stored);
    if (!burst) return null;
    return { kind: 'burst', ...burst, draws: await loadedDraws(burst.draws) };
  };
  const readReaching = async (stored: StoredOverlay): Promise<ModuleLook | null> => {
    const reaching = readShipBeam(stored);
    return reaching && { kind: 'beam', ...reaching, draws: await loadedDraws(reaching.beam.draws) };
  };
  const readOverlay = async (file: string): Promise<ModuleLook | null> => {
    const stored = (await json<StoredOverlay>(`${base}modules/${file}.json`, signal)) ?? {};
    if ('kind' in stored && stored.kind === 'beam') return readReaching(stored);
    if ('meshes' in stored) return readBurst(stored);
    const { length, layers } = stored;
    if (typeof length !== 'number' || !Array.isArray(layers)) return null;
    if (!layers.every((one) => isPart(one, VOLUME_CONSTANTS.length) && Array.isArray(one.curves)))
      return null;
    return { kind: 'overlay', length, layers: await Promise.all(layers.map(withMaps)) };
  };
  const readHiding = async (file: string, starts: string): Promise<ModuleLook | null> => {
    const [stored, places, skins] = await Promise.all([
      json<unknown>(`${base}modules/${file}.json`, signal),
      json<Record<string, number[]>>(`${base}modules/${starts}.json`, signal),
      source.index(),
    ]);
    const hull = skins?.types[typeId]?.[0] ?? '';
    const look = readCloak(stored, skins?.cloakStarts?.[hull] ?? places?.[hull]);
    if (!look) return null;
    const files = [...new Set([look.noise, ...cloakMaps(look)])];
    const loaded = new Map(
      await Promise.all(files.map(async (map) => [map, await mapOf(map)] as const))
    );
    const imageOf = (map: string) => loaded.get(map)!;
    return { kind: 'cloak', ...withCloakTextures(look, imageOf, imageOf) };
  };
  const lookOf = ({ look, file, starts }: KnownModule) =>
    kept(looks, look!, () => {
      if (starts) return readHiding(file!, starts);
      return look === 'shield' ? readShield(file!) : readOverlay(file!);
    });

  return async (modules: ReadonlyArray<number>): Promise<ActiveModule[]> => {
    if (modules.length === 0) return [];
    const known = knownModules(await turretIndex(source), modules);
    const loaded = await Promise.all(
      known.map(async (module): Promise<ActiveModule[]> => {
        const { id, kind, cycle } = module;
        if (module.look === null) return [{ id, kind, cycle, look: null }];
        const look = await lookOf(module).catch(() => null);
        return look ? [{ id, kind, cycle, look }] : [];
      })
    );
    return loaded.flat();
  };
}

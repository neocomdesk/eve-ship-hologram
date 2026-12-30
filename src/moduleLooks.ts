import { knownModules, type KnownModule, type ShipKind } from './moduleKinds.ts';
import {
  ARMOR_CONSTANTS,
  SHIELD_CONSTANTS,
  VOLUME_CONSTANTS,
} from './moduleShaderNames.ts';
import { cloakMaps, readCloak, withCloakTextures, type CloakLook } from './cloak.ts';
import { texturesOf } from './effects.ts';
import { readPlayed, withTextures, type Played } from './played.ts';
import type { SkinSource } from './skin.ts';
import { bitmap, json, turretIndex } from './turretLoad.ts';
import type { LookCurve } from './weapon.ts';

export interface LookPart {
  constants: number[][];
  maps: ImageBitmap[];
}

export type ModuleLook =
  | ({ kind: 'shield' | 'armor'; shape: number[] } & LookPart)
  | { kind: 'overlay'; length: number; layers: (LookPart & { curves: LookCurve[] })[] }
  | ({ kind: 'burst' } & Played<ImageBitmap>)
  | ({ kind: 'cloak' } & CloakLook<ImageBitmap>);

export interface ActiveModule {
  id: number;
  kind: ShipKind;
  cycle: number;
  look: ModuleLook | null;
}

interface StoredPart {
  constants: number[][];
  maps: string[];
}

const PART_CONSTANTS = { shield: SHIELD_CONSTANTS.length, armor: ARMOR_CONSTANTS.length };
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
  races?: Record<string, Partial<Record<'shield' | 'armor', StoredPart>>>;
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

  const readTank = async (kind: 'shield' | 'armor', file: string): Promise<ModuleLook | null> => {
    const tank = await json<StoredTank>(`${base}modules/${file}.json`, signal);
    const [hull, race] = tank?.ships?.[typeId] ?? [];
    const part = race === undefined ? undefined : tank?.races?.[race]?.[kind];
    const shape = hull === undefined ? undefined : tank?.shapes?.[hull];
    if (!isPart(part, PART_CONSTANTS[kind]) || !numbers(shape, SHAPE_NUMBERS)) return null;
    return { kind, shape, ...(await withMaps(part)) };
  };
  const readBurst = async (stored: StoredOverlay): Promise<ModuleLook | null> => {
    const burst = readPlayed(stored);
    if (!burst) return null;
    const files = [...new Set(texturesOf(burst.draws))];
    const loaded = await Promise.all(files.map(async (map) => [map, await mapOf(map)] as const));
    return { kind: 'burst', ...burst, draws: withTextures(burst.draws, new Map(loaded)) };
  };
  const readOverlay = async (file: string): Promise<ModuleLook | null> => {
    const stored = (await json<StoredOverlay>(`${base}modules/${file}.json`, signal)) ?? {};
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
    const look = readCloak(stored, places?.[skins?.types[typeId]?.[0] ?? '']);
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
      return look === 'shield' || look === 'armor' ? readTank(look, file!) : readOverlay(file!);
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

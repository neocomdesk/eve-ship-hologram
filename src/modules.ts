import { texturesOf, type EffectDraws } from './effects.ts';
import {
  BEAM_KINDS,
  knownModules,
  SHIP_KINDS,
  TOOL_KINDS,
  type BeamKind,
  type ShipKind,
  type ToolKind,
} from './moduleKinds.ts';
import { withTextures } from './played.ts';
import type { SkinSource } from './skin.ts';
import { bitmap, json, turretFitter, turretIndex } from './turretLoad.ts';
import type { HighSlots } from './turrets.ts';
import type { Spark } from './sparks.ts';
import { readWeapon, type Weapon } from './weapon.ts';

export type ModuleKind = 'guns' | ToolKind | BeamKind | ShipKind;

const AIMED_KINDS = [...TOOL_KINDS, ...BEAM_KINDS];

export type MissileSpeeds = Readonly<Record<number, number>>;

export interface ActiveModules {
  slots?: ReadonlyArray<number>;
  modules?: ReadonlyArray<number>;
  speeds?: MissileSpeeds;
}

export interface ModuleGroup {
  kind: ModuleKind;
  slots: number[];
  modules: number[];
}

export interface ModuleFit {
  highSlots?: HighSlots;
  modules?: ReadonlyArray<number>;
  subsystems?: ReadonlyArray<number>;
}

export async function moduleGroups(
  source: SkinSource,
  typeId: number,
  { highSlots = [], modules = [], subsystems = [] }: ModuleFit
): Promise<ModuleGroup[]> {
  const fitted = [...highSlots, ...modules].filter((id) => typeof id === 'number');
  if (fitted.length === 0) return [];
  const [fit, index] = await Promise.all([
    turretFitter(source, typeId)(highSlots, subsystems),
    turretIndex(source),
  ]);
  const slots = [...(fit?.placed ?? [])]
    .filter(([model]) => typeof fit!.index.models[model]!.weapon === 'string')
    .flatMap(([, { slots }]) => slots);
  const armed = [...new Set(slots)].sort((a, b) => a - b);
  const known = knownModules(index, fitted);
  const kindOf = (slot: number): ModuleKind =>
    AIMED_KINDS.find((kind) => index?.modules?.kinds?.[kind]?.includes(highSlots[slot]!)) ?? 'guns';
  const groups: ModuleGroup[] = [
    ...(['guns', ...AIMED_KINDS, ...SHIP_KINDS] as const).map((kind) => {
      const own = armed.filter((slot) => kindOf(slot) === kind);
      const running = known.filter((module) => module.kind === kind).map(({ id }) => id);
      return {
        kind,
        slots: own,
        modules: [...new Set([...own.map((slot) => highSlots[slot]!), ...running])],
      };
    }),
  ];
  return groups.filter(({ modules }) => modules.length > 0);
}

export interface Arms {
  weapon: Weapon;
  maps: (ImageBitmap | number[])[];
  draws?: EffectDraws<ImageBitmap>;
  sparks?: Spark<ImageBitmap>[];
}

export function armsLoader(base: string, signal: AbortSignal) {
  const maps = new Map<string, Promise<ImageBitmap>>();
  const arms = new Map<string, Promise<Arms | null>>();
  const mapOf = (file: string) => {
    let loading = maps.get(file);
    if (!loading) {
      loading = bitmap(`${base}effects/${file}.webp`, signal);
      loading.catch(() => maps.delete(file));
      maps.set(file, loading);
    }
    return loading;
  };
  signal.addEventListener('abort', () => {
    for (const loading of maps.values())
      loading.then(
        (map) => map.close(),
        () => undefined
      );
  });
  const sparksOf = async (sparks: Spark[]): Promise<Spark<ImageBitmap>[]> => {
    const loaded = await Promise.all(
      sparks.map(async (spark) => {
        const maps = await Promise.all(spark.maps.map(mapOf)).catch(() => null);
        return maps ? [{ ...spark, maps }] : [];
      })
    );
    return loaded.flat();
  };
  return (file: string): Promise<Arms | null> => {
    let loading = arms.get(file);
    if (!loading) {
      loading = json<unknown>(`${base}turrets/${file}.json`, signal).then(async (found) => {
        const weapon = readWeapon(found);
        if (!weapon) return null;
        const { maps: named, beam } = weapon.look;
        const [maps, sparks] = await Promise.all([
          Promise.all(named.map((map) => (typeof map === 'string' ? mapOf(map) : map))),
          sparksOf(weapon.look.sparks ?? []),
        ]);
        if (!beam) return { weapon, maps, sparks };
        const files = [...new Set(texturesOf(beam.draws))];
        const loaded = await Promise.all(files.map(async (map) => [map, await mapOf(map)] as const));
        return { weapon, maps, sparks, draws: withTextures(beam.draws, new Map(loaded)) };
      });
      loading.catch(() => arms.delete(file));
      arms.set(file, loading);
    }
    return loading;
  };
}

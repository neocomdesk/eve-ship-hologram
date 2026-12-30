import type { SkinSource } from './skin.ts';
import { bitmap, json, turretFitter, turretIndex } from './turretLoad.ts';
import type { HighSlots } from './turrets.ts';
import { readWeapon, type Weapon } from './weapon.ts';

export type ModuleKind = 'guns' | 'propulsion';

export interface ActiveModules {
  highSlots?: ReadonlyArray<number>;
  modules?: ReadonlyArray<number>;
}

export interface ModuleGroup {
  kind: ModuleKind;
  highSlots: number[];
  modules: number[];
}

export interface ModuleFit {
  highSlots?: HighSlots;
  modules?: ReadonlyArray<number>;
  subsystems?: ReadonlyArray<number>;
}

const propulsionOf = async (source: SkinSource, modules: ReadonlyArray<number>) => {
  if (modules.length === 0) return [];
  const known = new Set((await turretIndex(source))?.modules?.propulsion);
  return [...new Set(modules)].filter((id) => known.has(id));
};

export const isDriven = (source: SkinSource, modules: ReadonlyArray<number> = []) =>
  propulsionOf(source, modules).then(({ length }) => length > 0);

export async function moduleGroups(
  source: SkinSource,
  typeId: number,
  { highSlots = [], modules = [], subsystems = [] }: ModuleFit
): Promise<ModuleGroup[]> {
  const [fit, propulsion] = await Promise.all([
    turretFitter(source, typeId)(highSlots, subsystems),
    propulsionOf(source, modules),
  ]);
  const guns = [...(fit?.placed ?? [])]
    .filter(([model]) => typeof fit!.index.models[model]!.weapon === 'string')
    .flatMap(([, { slots }]) => slots);
  const armed = [...new Set(guns)].sort((a, b) => a - b);
  return [
    ...(armed.length > 0
      ? [
          {
            kind: 'guns' as const,
            highSlots: armed,
            modules: [...new Set(armed.map((slot) => highSlots[slot]!))],
          },
        ]
      : []),
    ...(propulsion.length > 0
      ? [{ kind: 'propulsion' as const, highSlots: [], modules: propulsion }]
      : []),
  ];
}

export interface Arms {
  weapon: Weapon;
  maps: (ImageBitmap | number[])[];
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
  return (file: string): Promise<Arms | null> => {
    let loading = arms.get(file);
    if (!loading) {
      loading = json<unknown>(`${base}turrets/${file}.json`, signal).then(async (found) => {
        const weapon = readWeapon(found);
        return weapon && { weapon, maps: await Promise.all(weapon.look.maps.map((map) => (typeof map === 'string' ? mapOf(map) : map))) };
      });
      loading.catch(() => arms.delete(file));
      arms.set(file, loading);
    }
    return loading;
  };
}

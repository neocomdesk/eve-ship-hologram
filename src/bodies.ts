import type { ShipFiles, ShipSet } from './ships.ts';
import type { BodyLook, SkinIndex, SkinSource } from './skin.ts';
import { json } from './turretLoad.ts';

const SLOTS = [1, 2, 3, 4];

interface BodyRow extends ShipFiles {
  look: string;
}

interface BodyList {
  subsystems?: Record<string, [slot: number, variant: number]>;
  bodies?: Record<string, BodyRow>;
}

export interface Body {
  name: string | null;
  ships: ShipSet;
  skins: SkinSource;
}

export function bodyVariant(list: BodyList, subsystems: ReadonlyArray<number>): string | null {
  const fitted = new Map(subsystems.flatMap((id) => (list.subsystems?.[id] ? [list.subsystems[id]] : [])));
  const variants = SLOTS.map((slot) => fitted.get(slot));
  return variants.includes(undefined) ? null : variants.join('');
}

export function withBody(
  index: SkinIndex | null,
  look: BodyLook | null,
  typeId: number,
  hull: string
): SkinIndex | null {
  const faction = index?.types[typeId]?.[1];
  if (!index || !look || faction === undefined) return null;
  const { paints, ...tables } = look;
  const known = index as unknown as Record<string, object | undefined>;
  const merged = Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [name, { ...known[name], ...rows }])
  );
  return {
    ...index,
    ...merged,
    types: { ...index.types, [typeId]: [hull, faction] },
    bodyPaints: paints ?? {},
  };
}

function bodySkins(skins: SkinSource, typeId: number, hull: string, file: string): SkinSource {
  let index: Promise<SkinIndex | null> | null = null;
  return {
    base: skins.base,
    root: skins,
    hold: skins.hold,
    index() {
      index ??= Promise.all([skins.index(), json<BodyLook>(`${skins.base}bodies/${file}.json`)])
        .then(([main, look]) => {
          if (!look) throw new Error(`bodies/${file}.json is not there`);
          return withBody(main, look, typeId, hull);
        })
        .catch((error: unknown) => {
          index = null;
          throw error;
        });
      return index;
    },
  };
}

export function bodySource(skins: SkinSource) {
  const lists = new Map<string, Promise<BodyList | null>>();
  const known = new Map<string, Body>();
  const listOf = (file: string) => {
    let list = lists.get(file);
    if (!list) {
      list = json<BodyList>(`${skins.base}bodies/${file}.json`);
      list.then(
        (found) => found ?? lists.delete(file),
        () => lists.delete(file)
      );
      lists.set(file, list);
    }
    return list;
  };
  return async (
    ships: ShipSet,
    typeId: number,
    subsystems: ReadonlyArray<number>
  ): Promise<Body> => {
    const keep = (name: string | null, make: () => Body) => {
      const key = `${typeId} ${name}`;
      const body = known.get(key) ?? make();
      known.set(key, body);
      return body;
    };
    const plain = () => keep(null, () => ({ name: null, ships, skins }));
    const file = ships.bodies(typeId);
    if (file === undefined || subsystems.length < SLOTS.length) return plain();
    const list = await listOf(file.list).catch(() => null);
    const variant = list && bodyVariant(list, subsystems);
    const row = variant ? list.bodies?.[variant] : undefined;
    if (!row) return plain();
    const name = `${file.hull}_${variant}`;
    return keep(name, () => ({
      name,
      ships: { ...ships, ship: () => ships.files(row) },
      skins: bodySkins(skins, typeId, name, row.look),
    }));
  };
}

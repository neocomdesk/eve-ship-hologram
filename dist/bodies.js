import { json } from "./turretLoad.js";
const SLOTS = [1, 2, 3, 4];
export function bodyVariant(list, subsystems) {
    const fitted = new Map(subsystems.flatMap((id) => (list.subsystems?.[id] ? [list.subsystems[id]] : [])));
    const variants = SLOTS.map((slot) => fitted.get(slot));
    return variants.includes(undefined) ? null : variants.join('');
}
export function withBody(index, look, typeId, hull) {
    const faction = index?.types[typeId]?.[1];
    if (!index || !look || faction === undefined)
        return null;
    const { paints, ...tables } = look;
    const known = index;
    const merged = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, { ...known[name], ...rows }]));
    return {
        ...index,
        ...merged,
        types: { ...index.types, [typeId]: [hull, faction] },
        bodyPaints: paints ?? {},
    };
}
function bodySkins(skins, typeId, hull, file) {
    let index = null;
    return {
        base: skins.base,
        root: skins,
        hold: skins.hold,
        index() {
            index ??= Promise.all([skins.index(), json(`${skins.base}bodies/${file}.json`)])
                .then(([main, look]) => {
                if (!look)
                    throw new Error(`bodies/${file}.json is not there`);
                return withBody(main, look, typeId, hull);
            })
                .catch((error) => {
                index = null;
                throw error;
            });
            return index;
        },
    };
}
export function bodySource(skins) {
    const lists = new Map();
    const known = new Map();
    const listOf = (file) => {
        let list = lists.get(file);
        if (!list) {
            list = json(`${skins.base}bodies/${file}.json`);
            list.then((found) => found ?? lists.delete(file), () => lists.delete(file));
            lists.set(file, list);
        }
        return list;
    };
    return async (ships, typeId, subsystems) => {
        const keep = (name, make) => {
            const key = `${typeId} ${name}`;
            const body = known.get(key) ?? make();
            known.set(key, body);
            return body;
        };
        const plain = () => keep(null, () => ({ name: null, ships, skins }));
        const file = ships.bodies(typeId);
        if (file === undefined || subsystems.length < SLOTS.length)
            return plain();
        const list = await listOf(file.list).catch(() => null);
        const variant = list && bodyVariant(list, subsystems);
        const row = variant ? list.bodies?.[variant] : undefined;
        if (!row)
            return plain();
        const name = `${file.hull}_${variant}`;
        return keep(name, () => ({
            name,
            ships: { ...ships, ship: () => ships.files(row) },
            skins: bodySkins(skins, typeId, name, row.look),
        }));
    };
}

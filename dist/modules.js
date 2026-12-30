import { knownModules, SHIP_KINDS } from "./moduleKinds.js";
import { bitmap, json, turretFitter, turretIndex } from "./turretLoad.js";
import { readWeapon } from "./weapon.js";
export async function moduleGroups(source, typeId, { highSlots = [], modules = [], subsystems = [] }) {
    const fitted = [...highSlots, ...modules].filter((id) => typeof id === 'number');
    if (fitted.length === 0)
        return [];
    const [fit, index] = await Promise.all([
        turretFitter(source, typeId)(highSlots, subsystems),
        turretIndex(source),
    ]);
    const slots = [...(fit?.placed ?? [])]
        .filter(([model]) => typeof fit.index.models[model].weapon === 'string')
        .flatMap(([, { slots }]) => slots);
    const armed = [...new Set(slots)].sort((a, b) => a - b);
    const known = knownModules(index, fitted);
    const groups = [
        {
            kind: 'guns',
            highSlots: armed,
            modules: [...new Set(armed.map((slot) => highSlots[slot]))],
        },
        ...SHIP_KINDS.map((kind) => ({
            kind,
            highSlots: [],
            modules: known.filter((module) => module.kind === kind).map(({ id }) => id),
        })),
    ];
    return groups.filter(({ modules }) => modules.length > 0);
}
export function armsLoader(base, signal) {
    const maps = new Map();
    const arms = new Map();
    const mapOf = (file) => {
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
            loading.then((map) => map.close(), () => undefined);
    });
    return (file) => {
        let loading = arms.get(file);
        if (!loading) {
            loading = json(`${base}turrets/${file}.json`, signal).then(async (found) => {
                const weapon = readWeapon(found);
                return weapon && { weapon, maps: await Promise.all(weapon.look.maps.map((map) => (typeof map === 'string' ? mapOf(map) : map))) };
            });
            loading.catch(() => arms.delete(file));
            arms.set(file, loading);
        }
        return loading;
    };
}

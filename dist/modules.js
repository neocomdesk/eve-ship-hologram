import { bitmap, json, turretFitter, turretIndex } from "./turretLoad.js";
import { readWeapon } from "./weapon.js";
const propulsionOf = async (source, modules) => {
    if (modules.length === 0)
        return [];
    const known = new Set((await turretIndex(source))?.modules?.propulsion);
    return [...new Set(modules)].filter((id) => known.has(id));
};
export const isDriven = (source, modules = []) => propulsionOf(source, modules).then(({ length }) => length > 0);
export async function moduleGroups(source, typeId, { highSlots = [], modules = [], subsystems = [] }) {
    const [fit, propulsion] = await Promise.all([
        turretFitter(source, typeId)(highSlots, subsystems),
        propulsionOf(source, modules),
    ]);
    const guns = [...(fit?.placed ?? [])]
        .filter(([model]) => typeof fit.index.models[model].weapon === 'string')
        .flatMap(([, { slots }]) => slots);
    const armed = [...new Set(guns)].sort((a, b) => a - b);
    return [
        ...(armed.length > 0
            ? [
                {
                    kind: 'guns',
                    highSlots: armed,
                    modules: [...new Set(armed.map((slot) => highSlots[slot]))],
                },
            ]
            : []),
        ...(propulsion.length > 0
            ? [{ kind: 'propulsion', highSlots: [], modules: propulsion }]
            : []),
    ];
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

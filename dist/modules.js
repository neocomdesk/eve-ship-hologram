import { texturesOf } from "./effects.js";
import { BEAM_KINDS, knownModules, SHIP_KINDS, TOOL_KINDS, } from "./moduleKinds.js";
import { withTextures } from "./played.js";
import { bitmap, json, turretFitter, turretIndex } from "./turretLoad.js";
import { readWeapon } from "./weapon.js";
const AIMED_KINDS = [...TOOL_KINDS, ...BEAM_KINDS];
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
    const kindOf = (slot) => AIMED_KINDS.find((kind) => index?.modules?.kinds?.[kind]?.includes(highSlots[slot])) ?? 'guns';
    const groups = [
        ...['guns', ...AIMED_KINDS, ...SHIP_KINDS].map((kind) => {
            const own = armed.filter((slot) => kindOf(slot) === kind);
            const running = known.filter((module) => module.kind === kind).map(({ id }) => id);
            return {
                kind,
                slots: own,
                modules: [...new Set([...own.map((slot) => highSlots[slot]), ...running])],
            };
        }),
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
    const sparksOf = async (sparks) => {
        const loaded = await Promise.all(sparks.map(async (spark) => {
            const maps = await Promise.all(spark.maps.map(mapOf)).catch(() => null);
            return maps ? [{ ...spark, maps }] : [];
        }));
        return loaded.flat();
    };
    return (file) => {
        let loading = arms.get(file);
        if (!loading) {
            loading = json(`${base}turrets/${file}.json`, signal).then(async (found) => {
                const weapon = readWeapon(found);
                if (!weapon)
                    return null;
                const { maps: named, beam } = weapon.look;
                const [maps, sparks] = await Promise.all([
                    Promise.all(named.map((map) => (typeof map === 'string' ? mapOf(map) : map))),
                    sparksOf(weapon.look.sparks ?? []),
                ]);
                if (!beam)
                    return { weapon, maps, sparks };
                const files = [...new Set(texturesOf(beam.draws))];
                const loaded = await Promise.all(files.map(async (map) => [map, await mapOf(map)]));
                return { weapon, maps, sparks, draws: withTextures(beam.draws, new Map(loaded)) };
            });
            loading.catch(() => arms.delete(file));
            arms.set(file, loading);
        }
        return loading;
    };
}

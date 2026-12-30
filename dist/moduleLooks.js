import { knownModules } from "./moduleKinds.js";
import { ARMOR_CONSTANTS, SHIELD_CONSTANTS, VOLUME_CONSTANTS, } from "./moduleShaderNames.js";
import { cloakMaps, readCloak, withCloakTextures } from "./cloak.js";
import { texturesOf } from "./effects.js";
import { readPlayed, withTextures } from "./played.js";
import { bitmap, json, turretIndex } from "./turretLoad.js";
const PART_CONSTANTS = { shield: SHIELD_CONSTANTS.length, armor: ARMOR_CONSTANTS.length };
const SHAPE_NUMBERS = 7;
const MAPS = 2;
const numbers = (value, count) => Array.isArray(value) && value.length === count && value.every(Number.isFinite);
const isPart = (part, constants) => Array.isArray(part?.constants) &&
    part.constants.length === constants &&
    part.constants.every((row) => numbers(row, 4)) &&
    Array.isArray(part.maps) &&
    part.maps.length === MAPS &&
    part.maps.every((map) => typeof map === 'string');
export function moduleLoader(source, typeId, signal) {
    const { base } = source;
    const maps = new Map();
    const looks = new Map();
    const kept = (known, name, load) => {
        let loading = known.get(name);
        if (!loading) {
            loading = load();
            loading.catch(() => known.delete(name));
            known.set(name, loading);
        }
        return loading;
    };
    const mapOf = (file) => kept(maps, file, () => bitmap(`${base}effects/${file}.webp`, signal));
    const withMaps = async (part) => ({
        ...part,
        maps: await Promise.all(part.maps.map(mapOf)),
    });
    signal.addEventListener('abort', () => {
        for (const loading of maps.values())
            loading.then((map) => map.close(), () => undefined);
    });
    const readTank = async (kind, file) => {
        const tank = await json(`${base}modules/${file}.json`, signal);
        const [hull, race] = tank?.ships?.[typeId] ?? [];
        const part = race === undefined ? undefined : tank?.races?.[race]?.[kind];
        const shape = hull === undefined ? undefined : tank?.shapes?.[hull];
        if (!isPart(part, PART_CONSTANTS[kind]) || !numbers(shape, SHAPE_NUMBERS))
            return null;
        return { kind, shape, ...(await withMaps(part)) };
    };
    const readBurst = async (stored) => {
        const burst = readPlayed(stored);
        if (!burst)
            return null;
        const files = [...new Set(texturesOf(burst.draws))];
        const loaded = await Promise.all(files.map(async (map) => [map, await mapOf(map)]));
        return { kind: 'burst', ...burst, draws: withTextures(burst.draws, new Map(loaded)) };
    };
    const readOverlay = async (file) => {
        const stored = (await json(`${base}modules/${file}.json`, signal)) ?? {};
        if ('meshes' in stored)
            return readBurst(stored);
        const { length, layers } = stored;
        if (typeof length !== 'number' || !Array.isArray(layers))
            return null;
        if (!layers.every((one) => isPart(one, VOLUME_CONSTANTS.length) && Array.isArray(one.curves)))
            return null;
        return { kind: 'overlay', length, layers: await Promise.all(layers.map(withMaps)) };
    };
    const readHiding = async (file, starts) => {
        const [stored, places, skins] = await Promise.all([
            json(`${base}modules/${file}.json`, signal),
            json(`${base}modules/${starts}.json`, signal),
            source.index(),
        ]);
        const look = readCloak(stored, places?.[skins?.types[typeId]?.[0] ?? '']);
        if (!look)
            return null;
        const files = [...new Set([look.noise, ...cloakMaps(look)])];
        const loaded = new Map(await Promise.all(files.map(async (map) => [map, await mapOf(map)])));
        const imageOf = (map) => loaded.get(map);
        return { kind: 'cloak', ...withCloakTextures(look, imageOf, imageOf) };
    };
    const lookOf = ({ look, file, starts }) => kept(looks, look, () => {
        if (starts)
            return readHiding(file, starts);
        return look === 'shield' || look === 'armor' ? readTank(look, file) : readOverlay(file);
    });
    return async (modules) => {
        if (modules.length === 0)
            return [];
        const known = knownModules(await turretIndex(source), modules);
        const loaded = await Promise.all(known.map(async (module) => {
            const { id, kind, cycle } = module;
            if (module.look === null)
                return [{ id, kind, cycle, look: null }];
            const look = await lookOf(module).catch(() => null);
            return look ? [{ id, kind, cycle, look }] : [];
        }));
        return loaded.flat();
    };
}

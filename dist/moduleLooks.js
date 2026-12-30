import { readShipBeam } from "./beam.js";
import { knownModules } from "./moduleKinds.js";
import { SHIELD_CONSTANTS, VOLUME_CONSTANTS, } from "./moduleShaderNames.js";
import { cloakMaps, readCloak, withCloakTextures } from "./cloak.js";
import { texturesOf } from "./effects.js";
import { readPlayed, withTextures } from "./played.js";
import { bitmap, json, turretIndex } from "./turretLoad.js";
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
    const readShield = async (file) => {
        const [tank, skins] = await Promise.all([
            json(`${base}modules/${file}.json`, signal),
            source.index(),
        ]);
        const [hull, race] = tank?.ships?.[typeId] ?? [];
        const drawn = skins?.types[typeId]?.[0] ?? '';
        const part = race === undefined ? undefined : tank?.races?.[race]?.shield;
        const shape = skins?.shapes?.[drawn] ?? tank?.shapes?.[hull ?? ''];
        if (!isPart(part, SHIELD_CONSTANTS.length) || !numbers(shape, SHAPE_NUMBERS))
            return null;
        return { kind: 'shield', shape, ...(await withMaps(part)) };
    };
    const loadedDraws = async (draws) => {
        const files = [...new Set(texturesOf(draws))];
        const loaded = await Promise.all(files.map(async (map) => [map, await mapOf(map)]));
        return withTextures(draws, new Map(loaded));
    };
    const readBurst = async (stored) => {
        const burst = readPlayed(stored);
        if (!burst)
            return null;
        return { kind: 'burst', ...burst, draws: await loadedDraws(burst.draws) };
    };
    const readReaching = async (stored) => {
        const reaching = readShipBeam(stored);
        return reaching && { kind: 'beam', ...reaching, draws: await loadedDraws(reaching.beam.draws) };
    };
    const readOverlay = async (file) => {
        const stored = (await json(`${base}modules/${file}.json`, signal)) ?? {};
        if ('kind' in stored && stored.kind === 'beam')
            return readReaching(stored);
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
        const hull = skins?.types[typeId]?.[0] ?? '';
        const look = readCloak(stored, skins?.cloakStarts?.[hull] ?? places?.[hull]);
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
        return look === 'shield' ? readShield(file) : readOverlay(file);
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

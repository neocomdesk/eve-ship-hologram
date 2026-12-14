import { unpackHull } from "./hull.js";
import { isMount, packMounts, turretPlacements, } from "./turrets.js";
const NO_CLIP = -1e9;
const indexes = new WeakMap();
async function json(url, signal) {
    const response = await fetch(url, { signal });
    return response.ok ? (await response.json()) : null;
}
async function bitmap(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok)
        throw new Error(`${url}: ${response.status}`);
    return createImageBitmap(await response.blob(), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
    });
}
function turretIndex(source) {
    let loading = indexes.get(source);
    if (!loading) {
        loading = source.index().then(async (skins) => {
            const file = skins?.turretIndex;
            if (typeof file !== 'string')
                return null;
            const found = await json(`${source.base}turrets/${file}.json`);
            return found && typeof found.types === 'object' && Array.isArray(found.models) ? found : null;
        });
        const forget = () => {
            if (indexes.get(source) === loading)
                indexes.delete(source);
        };
        loading.then((found) => found ?? forget(), forget);
        indexes.set(source, loading);
    }
    return loading;
}
export async function loadModel(base, model, signal) {
    const response = await fetch(`${base}turrets/${model.mesh}.hull`, { signal });
    if (!response.ok)
        throw new Error(`${model.mesh}: ${response.status}`);
    const packed = response.body.pipeThrough(new DecompressionStream('gzip'));
    const mesh = unpackHull(await new Response(packed).arrayBuffer());
    const optional = (file) => file ? bitmap(`${base}sets/${file}.webp`, signal).catch(() => null) : Promise.resolve(null);
    const [skin, surface, normal, pose] = await Promise.allSettled([
        bitmap(`${base}sets/${model.set}.webp`, signal),
        optional(model.surface),
        optional(model.normal),
        typeof model.pose === 'string'
            ? json(`${base}turrets/${model.pose}.json`, signal)
            : null,
    ]);
    const ready = (map) => map.status === 'fulfilled' ? map.value : null;
    if (skin.status === 'rejected') {
        ready(surface)?.close();
        ready(normal)?.close();
        throw skin.reason;
    }
    return {
        mesh,
        maps: [skin.value, ready(surface), ready(normal)],
        clip: typeof model.clip === 'number' ? model.clip : NO_CLIP,
        pose: pose.status === 'fulfilled' ? pose.value : null,
    };
}
export function turretLoader(source, typeId, signal) {
    let mounts = null;
    const models = new Map();
    const hullMounts = async () => {
        const skins = await source.index();
        const [hull] = skins?.types[typeId] ?? [];
        const file = hull === undefined ? undefined : skins?.turrets?.[hull];
        return typeof file === 'string'
            ? json(`${source.base}turrets/${file}.json`, signal)
            : null;
    };
    return async (slots) => {
        if (!slots.some((slot) => typeof slot === 'number'))
            return [];
        const index = await turretIndex(source);
        mounts ??= hullMounts().catch(() => null);
        const found = await mounts;
        if (!index || !found)
            return [];
        const placed = turretPlacements(slots, index, found);
        const loaded = await Promise.all([...placed].map(async ([model, rows]) => {
            let turret = models.get(model);
            if (!turret) {
                turret = loadModel(source.base, index.models[model], signal).catch(() => null);
                models.set(model, turret);
            }
            const ready = await turret;
            return ready ? [{ model, turret: ready, mounts: packMounts(rows) }] : [];
        }));
        return loaded.flat();
    };
}
const isSolid = (value) => {
    const entry = value;
    return (typeof entry === 'object' &&
        entry !== null &&
        typeof entry.mesh === 'string' &&
        typeof entry.set === 'string' &&
        Array.isArray(entry.mounts) &&
        entry.mounts.every(isMount));
};
export async function loadOpaques(base, file, signal) {
    if (typeof file !== 'string')
        return [];
    const entries = await json(`${base}turrets/${file}.json`, signal).catch(() => null);
    if (!Array.isArray(entries))
        return [];
    const placed = await Promise.all(entries.map(async (entry, model) => {
        if (!isSolid(entry))
            return [];
        const turret = await loadModel(base, entry, signal).catch(() => null);
        return turret ? [{ model, turret, mounts: packMounts(entry.mounts) }] : [];
    }));
    return placed.flat();
}

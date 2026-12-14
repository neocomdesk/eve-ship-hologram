import { unpackHull } from "./hull.js";
import { packMounts, turretPlacements, } from "./turrets.js";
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
            return found && typeof found.types === 'object' && Array.isArray(found.models)
                ? found
                : null;
        });
        loading.catch(() => indexes.delete(source));
        indexes.set(source, loading);
    }
    return loading;
}
async function loadModel(base, model, signal) {
    const response = await fetch(`${base}turrets/${model.mesh}.hull`, { signal });
    if (!response.ok)
        throw new Error(`${model.mesh}: ${response.status}`);
    const packed = response.body.pipeThrough(new DecompressionStream('gzip'));
    const mesh = unpackHull(await new Response(packed).arrayBuffer());
    const optional = (file) => file ? bitmap(`${base}sets/${file}.webp`, signal).catch(() => null) : Promise.resolve(null);
    const [skin, surface, normal] = await Promise.all([
        bitmap(`${base}sets/${model.set}.webp`, signal),
        optional(model.surface),
        optional(model.normal),
    ]);
    return {
        mesh,
        maps: [skin, surface, normal],
        clip: typeof model.clip === 'number' ? model.clip : NO_CLIP,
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

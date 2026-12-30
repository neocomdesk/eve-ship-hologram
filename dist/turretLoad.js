import { unpackHull } from "./hull.js";
import { fittedMounts, isMount, isSubsystemOf, packMounts, turretPlacements, } from "./turrets.js";
const NO_CLIP = -1e9;
const indexes = new WeakMap();
export async function json(url, signal) {
    const response = await fetch(url, { signal });
    return response.ok ? (await response.json()) : null;
}
export async function bitmap(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok)
        throw new Error(`${url}: ${response.status}`);
    return createImageBitmap(await response.blob(), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
    });
}
export function turretIndex(asked) {
    const source = asked.root ?? asked;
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
        ...(typeof model.weapon === 'string' ? { weapon: model.weapon } : {}),
    };
}
export function turretFitter(source, typeId, signal) {
    let mounts = null;
    const entries = new Map();
    const hullOf = async () => {
        const skins = await source.index();
        const [hull] = skins?.types[typeId] ?? [];
        return { skins, hull };
    };
    const hullMounts = async () => {
        const { skins, hull } = await hullOf();
        const siege = hull === undefined ? undefined : skins?.siege?.[hull];
        const sieged = typeof siege === 'string'
            ? await json(`${source.base}siege/${siege}.json`, signal).catch(() => null)
            : null;
        if (sieged?.mounts)
            return sieged.mounts;
        const file = hull === undefined ? undefined : skins?.turrets?.[hull];
        return typeof file === 'string'
            ? json(`${source.base}turrets/${file}.json`, signal)
            : null;
    };
    const subsystemMounts = async (fitted) => {
        const { skins, hull } = await hullOf();
        const known = skins?.subsystems;
        if (hull === undefined || !known || typeof known.types !== 'object')
            return undefined;
        if (!Object.values(known.types).some((name) => typeof name === 'string' && isSubsystemOf(hull, name)))
            return undefined;
        const names = fitted.flatMap((id) => known.types[id] ?? []);
        const loaded = new Map();
        await Promise.all(names.map(async (name) => {
            const file = known.hulls?.[name];
            if (typeof file !== 'string')
                return;
            let entry = entries.get(name);
            if (!entry) {
                entry = json(`${source.base}turrets/${file}.json`, signal).catch(() => null);
                entries.set(name, entry);
            }
            const found = await entry;
            if (found && typeof found.mounts === 'object')
                loaded.set(name, found);
        }));
        return fittedMounts(hull, names, loaded);
    };
    return async (slots, subsystems = []) => {
        if (!slots.some((slot) => typeof slot === 'number'))
            return null;
        const index = await turretIndex(source);
        mounts ??= hullMounts().catch(() => null);
        const found = (await subsystemMounts(subsystems).catch(() => null)) ?? (await mounts);
        return index && found ? { index, placed: turretPlacements(slots, index, found) } : null;
    };
}
export function turretLoader(source, typeId, signal) {
    const fitted = turretFitter(source, typeId, signal);
    const models = new Map();
    return async (slots, subsystems = []) => {
        const fit = await fitted(slots, subsystems);
        if (!fit)
            return [];
        const { index, placed } = fit;
        const cycleOf = (slot) => index.modules?.cycles?.[slots[slot]] ?? 0;
        const loaded = await Promise.all([...placed].map(async ([model, { rows, slots: taken }]) => {
            let turret = models.get(model);
            if (!turret) {
                turret = loadModel(source.base, index.models[model], signal).catch(() => null);
                models.set(model, turret);
            }
            const ready = await turret;
            if (!ready)
                return [];
            const packed = packMounts(rows, taken);
            return [{ turret: ready, mounts: packed, cycles: packed.slots.map(cycleOf) }];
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
    const placed = await Promise.all(entries.map(async (entry) => {
        if (!isSolid(entry))
            return [];
        const turret = await loadModel(base, entry, signal).catch(() => null);
        return turret ? [{ turret, mounts: packMounts(entry.mounts) }] : [];
    }));
    return placed.flat();
}

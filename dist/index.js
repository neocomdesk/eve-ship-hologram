import { loadLogos, logoKinds } from "./banners.js";
import { bodySource } from "./bodies.js";
import { closeFiles, loadFaces, loadFiles } from "./load.js";
import { createQuality } from "./quality.js";
import { showShip } from "./show.js";
import { fetchShipIndex, folders, readHologram } from "./ships.js";
import { DesignRefused, designReport, designSource, } from "./designs.js";
import { paintSource } from "./paints.js";
import { hasClips, hasDirtMap, logosOf, hasSiegeLook, loadClips, loadIdlePose, loadSkin, skinBitmaps, skinSource, } from "./skin.js";
import { armsLoader, moduleGroups, } from "./modules.js";
import { moduleLoader } from "./moduleLooks.js";
import { turretLoader } from "./turretLoad.js";
export { STANCE_KINDS } from "./stances.js";
export { DIRT } from "./dirt.js";
export { DEFAULT_SUN } from "./sun.js";
function childOf(signal) {
    const child = new AbortController();
    if (signal.aborted)
        child.abort();
    signal.addEventListener('abort', () => child.abort(), { once: true, signal: child.signal });
    return child;
}
export function createHologram(urls) {
    const resolved = folders(urls);
    const base = resolved.baseUrl;
    const skins = skinSource(base);
    const paints = paintSource(skins);
    const designs = designSource(skins);
    const bodyOf = bodySource(skins);
    const quality = createQuality();
    let ships = null;
    const loadShips = () => (ships ??= fetchShipIndex(base).then((index) => readHologram(index, resolved), (error) => {
        ships = null;
        throw error;
    }));
    return {
        async hasShip(typeId) {
            return (await loadShips()).ship(typeId) !== undefined;
        },
        async hasWarp(typeId) {
            return (await loadShips()).ship(typeId) !== undefined;
        },
        hasWarpClip: (typeId) => hasClips(skins, typeId, 'warps').catch(() => false),
        hasDirt: (typeId) => hasDirtMap(skins, typeId).catch(() => false),
        logosFor: (typeId) => logosOf(skins, typeId).catch(() => logoKinds(null)),
        hasSiege: (typeId) => Promise.all([hasClips(skins, typeId, 'siege'), hasSiegeLook(skins, typeId)]).then((found) => found.includes(true), () => false),
        skinsFor: (typeId) => paints.choices(typeId).catch(() => []),
        modulesFor: async (typeId, fit) => {
            try {
                const body = await bodyOf(await loadShips(), typeId, fit.subsystems ?? []);
                return await moduleGroups(body.skins, typeId, fit);
            }
            catch {
                return [];
            }
        },
        async show(canvas, typeId, options = {}) {
            const { signal = new AbortController().signal, animate = true, particles = true, skin = null, design = null, background = 'default', emblems, subsystems = [], ...rest } = options;
            const loadersOf = ({ skins: source }, loading) => ({
                pose: loadIdlePose(source, typeId).catch(() => null),
                stances: loadClips(source, typeId, loading).catch(() => null),
                warps: loadClips(source, typeId, loading, 'warps').catch(() => null),
                sieges: loadClips(source, typeId, loading, 'siege').catch(() => null),
                turrets: turretLoader(source, typeId, loading),
                modules: moduleLoader(source, typeId, loading),
            });
            const release = skins.hold();
            let set;
            let shown;
            let body;
            let wanted;
            let standing = childOf(signal);
            try {
                set = await loadShips();
                wanted = body = await bodyOf(set, typeId, subsystems);
                const draw = () => showShip(canvas, body.ships, typeId, {
                    ...rest,
                    quality,
                    transparent: background !== 'default',
                    signal,
                    arms: armsLoader(skins.base, signal),
                    ...loadersOf(body, standing.signal),
                });
                shown = await draw().catch(async (error) => {
                    if (body.name === null || signal.aborted)
                        throw error;
                    standing.abort();
                    standing = childOf(signal);
                    wanted = body = await bodyOf(set, typeId, []);
                    return draw();
                });
            }
            finally {
                release();
            }
            const detail = { siege: !rest.compact || rest.siege === true, bends: !rest.compact };
            let omitted = { siege: false, bends: false };
            const paintOf = ({ skin, design }, on, loading) => {
                if (design != null)
                    return designs.paint(typeId, design);
                return skin == null ? Promise.resolve(null) : paints.paint(typeId, skin, loading, on.skins);
            };
            let chosen = { skin, design };
            let painted = null;
            let worn = emblems ?? null;
            let fitting = 0;
            let drawing = Promise.resolve();
            let latest = Promise.resolve(null);
            let wearing = new AbortController();
            signal.addEventListener('abort', () => wearing.abort(), { once: true });
            const wear = (choice, animateIt = animate, kept = null) => {
                chosen = choice;
                wearing.abort();
                const request = (wearing = new AbortController());
                const loading = request.signal;
                const target = wanted;
                const files = target === body ? null : loadFiles(target.ships, typeId, loading, false);
                let used = false;
                let refusal = null;
                const report = (worn) => choice.design == null || loading.aborted
                    ? null
                    : designReport(worn?.design ?? null, refusal);
                const paint = painted?.choice === choice && painted.body === target
                    ? Promise.resolve(painted.paint)
                    : paintOf(choice, target, loading);
                return paint
                    .then((found) => {
                    painted = { choice, body: target, paint: found };
                    return found;
                })
                    .catch((error) => {
                    if (choice.design != null)
                        refusal = error instanceof DesignRefused ? error.reason : 'unavailable';
                    return null;
                })
                    .then(async (worn) => {
                    const parts = files ? (await files).hull.parts.length : shown.partCount;
                    return loadSkin(target.skins, typeId, parts, loading, particles, worn, { ...detail });
                })
                    .then(async (loaded) => {
                    const drop = () => {
                        for (const bitmap of loaded ? skinBitmaps(loaded) : [])
                            bitmap?.close();
                    };
                    if (!files) {
                        if (!loaded)
                            return report(null);
                        await drawing;
                        if (loading.aborted) {
                            drop();
                            return null;
                        }
                        omitted = loaded.omitted;
                        await shown.applySkin(loaded, animate, kept !== null, animateIt);
                        return report(loaded);
                    }
                    if (!loaded)
                        throw new Error(`${target.name ?? 'the hull'} has no skin`);
                    const [next, emblazoned] = await Promise.all([files, loadLogos(worn ?? {}, loading)]);
                    if (loading.aborted) {
                        drop();
                        for (const logo of emblazoned)
                            logo?.close();
                        return null;
                    }
                    omitted = loaded.omitted;
                    used = true;
                    body = target;
                    const before = standing;
                    standing = childOf(signal);
                    const loaders = loadersOf(target, standing.signal);
                    drawing = drawing
                        .then(() => shown.setBody(next, loaders, loaded, emblazoned, animate))
                        .finally(() => before.abort());
                    await drawing;
                    return report(loaded);
                })
                    .catch(() => {
                    if (!loading.aborted)
                        wanted = body;
                    if (kept)
                        return kept.report;
                    refusal = 'unavailable';
                    return report(null);
                })
                    .finally(() => {
                    if (!used)
                        void files?.then(closeFiles, () => undefined);
                });
            };
            latest = wear(chosen);
            const load = (more) => {
                Object.assign(detail, more);
                const awaited = latest;
                void awaited.then((report) => {
                    if (awaited !== latest || signal.aborted)
                        return;
                    if ((detail.siege && omitted.siege) || (detail.bends && omitted.bends))
                        latest = wear(chosen, animate, { report });
                });
            };
            let logos = new AbortController();
            signal.addEventListener('abort', () => logos.abort(), { once: true });
            const emblazon = async (next) => {
                worn = next;
                logos.abort();
                const request = (logos = new AbortController());
                const loaded = await loadLogos(next ?? {}, request.signal);
                if (request.signal.aborted) {
                    for (const logo of loaded)
                        logo?.close();
                    return;
                }
                shown.setEmblems(loaded);
            };
            if (emblems)
                void emblazon(emblems);
            let backing = new AbortController();
            signal.addEventListener('abort', () => backing.abort(), { once: true });
            const back = async (next, fade) => {
                backing.abort();
                const request = (backing = new AbortController());
                if (next === 'default') {
                    shown.setBackground(null, false, fade);
                    return;
                }
                const clear = next === 'transparent';
                const files = clear ? set.backdrop.studio : set.backdrop.sky(next);
                const faces = await loadFaces(files, request.signal).catch(() => null);
                if (request.signal.aborted) {
                    for (const bitmap of faces ?? [])
                        bitmap.close();
                    return;
                }
                shown.setBackground(faces, clear, fade);
            };
            if (background !== 'default')
                void back(background, animate);
            return {
                setStance: (stance, animateIt = animate) => shown.setStance(stance, animateIt),
                setWarp: (warp, animateIt = animate) => shown.setWarp(warp, animateIt),
                setSiege: (siege, animateIt = animate) => {
                    if (siege)
                        load({ siege: true });
                    shown.setSiege(siege, animateIt);
                },
                setExpanded: (expanded) => {
                    if (expanded)
                        load({ siege: true, bends: true });
                    shown.setExpanded(expanded);
                },
                setHighSlots: (slots) => shown.setHighSlots(slots),
                setSubsystems: async (ids) => {
                    const request = ++fitting;
                    const next = await bodyOf(set, typeId, ids);
                    if (signal.aborted || request !== fitting)
                        return;
                    if (next !== wanted) {
                        wanted = next;
                        latest = wear(chosen);
                    }
                    await latest;
                },
                setActive: (active, animateIt = animate) => shown.setActive(active, animateIt),
                setSkin: async (materialSetId) => {
                    if (!signal.aborted)
                        await (latest = wear({ skin: materialSetId }));
                },
                setDesign: (next, animateIt = animate) => signal.aborted ? Promise.resolve(null) : (latest = wear({ design: next }, animateIt)),
                designReport: () => latest,
                setEmblems: (next) => (signal.aborted ? Promise.resolve() : emblazon(next)),
                setBackground: (next) => (signal.aborted ? Promise.resolve() : back(next, animate)),
                setPadding: (padding) => shown.setPadding(padding),
                setSun: (sun) => shown.setSun(sun),
                setDirt: (level) => shown.setDirt(level),
                capture: () => shown.capture(),
            };
        },
    };
}

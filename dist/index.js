import { loadLogos, logoKinds } from "./banners.js";
import { loadFaces } from "./load.js";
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
export function createHologram(urls) {
    const resolved = folders(urls);
    const base = resolved.baseUrl;
    const skins = skinSource(base);
    const paints = paintSource(skins);
    const designs = designSource(skins);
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
        modulesFor: (typeId, fit) => moduleGroups(skins, typeId, fit).catch(() => []),
        async show(canvas, typeId, options = {}) {
            const { signal = new AbortController().signal, animate = true, particles = true, skin = null, design = null, background = 'default', emblems, ...rest } = options;
            const release = skins.hold();
            let set;
            let shown;
            try {
                set = await loadShips();
                shown = await showShip(canvas, set, typeId, {
                    ...rest,
                    transparent: background !== 'default',
                    signal,
                    pose: loadIdlePose(skins, typeId).catch(() => null),
                    stances: loadClips(skins, typeId, signal).catch(() => null),
                    warps: loadClips(skins, typeId, signal, 'warps').catch(() => null),
                    sieges: loadClips(skins, typeId, signal, 'siege').catch(() => null),
                    turrets: turretLoader(skins, typeId, signal),
                    arms: armsLoader(skins.base, signal),
                    modules: moduleLoader(skins, typeId, signal),
                });
            }
            finally {
                release();
            }
            const detail = { siege: !rest.compact || rest.siege === true, bends: !rest.compact };
            let omitted = { siege: false, bends: false };
            const paintOf = ({ skin, design }, loading) => {
                if (design != null)
                    return designs.paint(typeId, design);
                return skin == null ? Promise.resolve(null) : paints.paint(typeId, skin, loading);
            };
            let chosen = { skin, design };
            let painted = null;
            let latest = Promise.resolve(null);
            let wearing = new AbortController();
            signal.addEventListener('abort', () => wearing.abort(), { once: true });
            const wear = (choice, animateIt = animate, standing = null) => {
                chosen = choice;
                wearing.abort();
                const request = (wearing = new AbortController());
                const loading = request.signal;
                let refusal = null;
                const report = (worn) => choice.design == null || loading.aborted
                    ? null
                    : designReport(worn?.design ?? null, refusal);
                const paint = painted?.choice === choice ? Promise.resolve(painted.paint) : paintOf(choice, loading);
                return paint
                    .then((found) => {
                    painted = { choice, paint: found };
                    return found;
                })
                    .catch((error) => {
                    if (choice.design != null)
                        refusal = error instanceof DesignRefused ? error.reason : 'unavailable';
                    return null;
                })
                    .then((worn) => loadSkin(skins, typeId, shown.partCount, loading, particles, worn, { ...detail }))
                    .then(async (loaded) => {
                    if (!loaded)
                        return report(null);
                    if (loading.aborted) {
                        for (const bitmap of skinBitmaps(loaded))
                            bitmap?.close();
                        return null;
                    }
                    omitted = loaded.omitted;
                    await shown.applySkin(loaded, animate, standing !== null, animateIt);
                    return report(loaded);
                }, () => {
                    if (standing)
                        return standing.report;
                    refusal = 'unavailable';
                    return report(null);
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
                setSubsystems: (ids) => shown.setSubsystems(ids),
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

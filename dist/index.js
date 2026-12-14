import { showShip } from "./show.js";
import { fetchShipIndex, folders, readHologram } from "./ships.js";
import { paintSource } from "./paints.js";
import { hasClips, loadClips, loadIdlePose, loadSkin, skinBitmaps, skinSource } from "./skin.js";
import { turretLoader } from "./turretLoad.js";
export { STANCE_KINDS } from "./stances.js";
export function createHologram(urls) {
    const resolved = folders(urls);
    const base = resolved.baseUrl;
    const skins = skinSource(base);
    const paints = paintSource(skins);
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
        skinsFor: (typeId) => paints.choices(typeId).catch(() => []),
        async show(canvas, typeId, options = {}) {
            const { signal = new AbortController().signal, animate = true, particles = true, skin, ...rest } = options;
            const shown = await showShip(canvas, await loadShips(), typeId, {
                ...rest,
                signal,
                pose: loadIdlePose(skins, typeId).catch(() => null),
                stances: loadClips(skins, typeId, signal).catch(() => null),
                warps: loadClips(skins, typeId, signal, 'warps').catch(() => null),
                turrets: turretLoader(skins, typeId, signal),
            });
            let wearing = new AbortController();
            signal.addEventListener('abort', () => wearing.abort(), { once: true });
            const wear = (materialSetId) => {
                wearing.abort();
                const request = (wearing = new AbortController());
                const loading = request.signal;
                const paint = materialSetId == null
                    ? Promise.resolve(null)
                    : paints.paint(typeId, materialSetId, loading).catch(() => null);
                void paint
                    .then((worn) => loadSkin(skins, typeId, shown.partCount, loading, particles, worn))
                    .then((loaded) => {
                    if (!loaded)
                        return;
                    if (request.signal.aborted) {
                        for (const bitmap of skinBitmaps(loaded))
                            bitmap?.close();
                        return;
                    }
                    shown.applySkin(loaded, animate);
                }, () => undefined);
            };
            wear(skin);
            return {
                setStance: (stance, animateIt = animate) => shown.setStance(stance, animateIt),
                setWarp: (warp, animateIt = animate) => shown.setWarp(warp, animateIt),
                setExpanded: (expanded) => shown.setExpanded(expanded),
                setHighSlots: (slots) => shown.setHighSlots(slots),
                setSubsystems: (ids) => shown.setSubsystems(ids),
                setSkin: (materialSetId) => {
                    if (!signal.aborted)
                        wear(materialSetId);
                },
            };
        },
    };
}

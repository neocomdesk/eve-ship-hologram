import { showShip } from "./show.js";
import { fetchShipIndex, folders, readHologram } from "./ships.js";
import { loadIdlePose, loadSkin, loadStances, skinSource } from "./skin.js";
export { STANCE_KINDS } from "./stances.js";
export function createHologram(urls) {
    const resolved = folders(urls);
    const base = resolved.baseUrl;
    const skins = skinSource(base);
    let ships = null;
    const loadShips = () => (ships ??= fetchShipIndex(base).then((index) => readHologram(index, resolved), (error) => {
        ships = null;
        throw error;
    }));
    return {
        async hasShip(typeId) {
            return (await loadShips()).ship(typeId) !== undefined;
        },
        async show(canvas, typeId, options = {}) {
            const { signal = new AbortController().signal, animate = true, particles = true, ...rest } = options;
            const shown = await showShip(canvas, await loadShips(), typeId, {
                ...rest,
                signal,
                pose: loadIdlePose(skins, typeId).catch(() => null),
                stances: loadStances(skins, typeId, signal).catch(() => null),
            });
            void loadSkin(skins, typeId, shown.partCount, signal, particles).then((skin) => {
                if (skin)
                    shown.applySkin(skin, animate);
            }, () => undefined);
            return {
                setStance: (stance, animateIt = animate) => shown.setStance(stance, animateIt),
                setExpanded: (expanded) => shown.setExpanded(expanded),
            };
        },
    };
}

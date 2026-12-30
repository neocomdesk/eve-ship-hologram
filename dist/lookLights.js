const isHaze = (haze) => haze === undefined || (Array.isArray(haze.items) && Array.isArray(haze.tints));
const isPainted = (kind) => kind === undefined ||
    (Array.isArray(kind.tints) &&
        Array.isArray(kind.sets) &&
        kind.sets.every((set) => Array.isArray(set?.maps)));
function isLookLights(file) {
    if (typeof file !== 'object' || file === null)
        return false;
    const { lamps, cones, planes, glows, haze } = file;
    return ((lamps === undefined || Array.isArray(lamps?.rows)) &&
        (cones === undefined || Array.isArray(cones)) &&
        isPainted(planes) &&
        isPainted(glows) &&
        isHaze(haze));
}
export const readLookLights = (file) => (isLookLights(file) ? file : {});
function withLookParts(entry, { lamps, cones }) {
    if (!entry || (!lamps && !cones))
        return entry;
    const worn = { ...entry };
    if (lamps) {
        delete worn.lights;
        if (lamps.parts)
            worn.lights = lamps.parts;
    }
    if (cones)
        delete worn.cones;
    return worn;
}
export function wornLights(own, look) {
    const { lamps, cones, planes, glows, haze } = look;
    return {
        lights: lamps?.rows ?? own.lights,
        lightTones: lamps ? (lamps.tones ?? null) : own.lightTones,
        lightSizes: lamps ? (lamps.sizes ?? null) : own.lightSizes,
        cones: cones ?? own.cones,
        spins: withLookParts(own.spins, look),
        moves: withLookParts(own.moves, look),
        planes: planes ?? own.planes,
        glows: glows ?? own.glows,
        haze: haze ?? own.haze,
    };
}

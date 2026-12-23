const isPainted = (kind) => kind === undefined || (Array.isArray(kind.sets) && Array.isArray(kind.tints));
export function readLookLights(file) {
    const { lamps, cones, planes, glows } = (file ?? {});
    const known = (lamps === undefined || Array.isArray(lamps.rows)) &&
        (cones === undefined || Array.isArray(cones)) &&
        isPainted(planes) &&
        isPainted(glows);
    return known ? (file ?? {}) : {};
}
export function withLookParts(entry, { lamps, cones }) {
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

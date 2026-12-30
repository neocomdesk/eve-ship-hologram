import { layersOf, readEffectDraws, } from "./effects.js";
const FRAME_FLOATS = 9;
const FIELDS = {
    frame: 12,
    color: 3,
    fresnel: 3,
    transforms: 12,
    scrolls: 12,
    tint: 8,
};
const isRow = (row, length) => Array.isArray(row) && row.length === length && row.every(Number.isFinite);
export const rowsFit = (rows, count, length) => rows === undefined ||
    (Array.isArray(rows) &&
        (rows.length === count || rows.length === 1) &&
        rows.every((row) => isRow(row, length)));
export function movesFit(moves, count) {
    if (moves === undefined)
        return true;
    return Object.entries(FIELDS).every(([field, length]) => rowsFit(moves[field], count, length));
}
export function readPlayed(entry) {
    const { length, times } = (entry ?? {});
    if (typeof length !== 'number' || !(length > 0))
        return null;
    if (!Array.isArray(times) || times.length < 2 || !times.every(Number.isFinite))
        return null;
    const draws = readEffectDraws(entry);
    if (!draws || !layersOf(draws).every(({ moves }) => movesFit(moves, times.length)))
        return null;
    return { length, times, draws };
}
const LISTS = [
    'layers',
    'alphaLayers',
    'moreLayers',
    'shadedLayers',
    'insideLayers',
    'cubeLayers',
    'volumeLayers',
];
function withLayers(draws, change) {
    const lists = LISTS.map((list) => [list, (draws[list] ?? []).map(change)]);
    return { meshes: draws.meshes, flares: [], layers: [], ...Object.fromEntries(lists) };
}
export function withTextures(draws, textures) {
    const worn = (part) => ({
        ...part,
        maps: part.maps.map((map) => textures.get(map)),
    });
    return withLayers(draws, ({ second, glass, motion, cube, volume, ...layer }) => ({
        ...worn(layer),
        ...(second ? { second: worn(second) } : {}),
        ...(glass ? { glass: worn(glass) } : {}),
        ...(motion ? { motion: worn(motion) } : {}),
        ...(cube ? { cube: worn(cube) } : {}),
        ...(volume ? { volume: worn(volume) } : {}),
    }));
}
export function scaledDraws(draws, scale) {
    const larger = (row) => row.map((value) => value * scale);
    const scaled = (moves) => moves.frame ? { ...moves, frame: moves.frame.map(larger) } : moves;
    return withLayers(draws, ({ frame, moves, far, long, soft, ...layer }) => ({
        ...layer,
        frame: larger(frame),
        ...(soft ? { soft: soft.map((value, i) => (i < 3 ? value * scale : value)) } : {}),
        ...(moves ? { moves: scaled(moves) } : {}),
        ...(far ? { far: scaled(far) } : {}),
        ...(long ? { long: scaled(long) } : {}),
    }));
}
const NEAR = { far: 0, long: 0 };
export function momentAt(times, time) {
    let next = times.findIndex((at) => at > time);
    if (next < 0)
        next = times.length - 1;
    next = Math.max(1, next);
    const [from, to] = [times[next - 1], times[next]];
    const along = Math.min(1, Math.max(0, (time - from) / (to - from || 1)));
    return (rows, i) => {
        if (!rows)
            return 0;
        if (rows.length === 1)
            return rows[0][i];
        const [before, after] = [rows[next - 1][i], rows[next][i]];
        return before + (after - before) * along;
    };
}
export function poseLayers(layers, times, time, reach = NEAR) {
    const at = momentAt(times, time);
    for (const layer of layers) {
        const { moves, far, long, frameNow, origin, color, fresnel, transforms, rates, rests, volume } = layer;
        if (!moves)
            continue;
        const write = (field, put) => {
            const rows = moves[field];
            if (!rows)
                return;
            for (let i = 0; i < FIELDS[field]; i++)
                put(i, at(rows, i) + at(far?.[field], i) * reach.far + at(long?.[field], i) * reach.long);
        };
        write('frame', (i, value) => {
            if (i < FRAME_FLOATS)
                frameNow[i] = value;
            else
                origin[i - FRAME_FLOATS] = value;
        });
        write('color', (i, value) => (color[i] = value));
        write('fresnel', (i, value) => (fresnel[i] = value));
        write('transforms', (i, value) => (transforms[i] = value));
        write('scrolls', (i, value) => {
            (i % 4 < 2 ? rates : rests)[(i >> 2) * 2 + (i % 2)] = value;
        });
        write('tint', (i, value) => {
            if (volume)
                volume.tint[i] = value;
        });
    }
}

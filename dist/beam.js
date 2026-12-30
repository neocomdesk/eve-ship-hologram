import { BEAM_PLACES, BEAM_REACH } from "./beamPlaces.js";
import { FLARE_FLOATS, layersOf, readEffectDraws } from "./effects.js";
import { momentAt, movesFit, poseLayers, rowsFit, scaledDraws } from "./played.js";
const isSpan = (span) => Array.isArray(span) && span.length === 2 && span.every(Number.isFinite) && span[0] <= span[1];
const isPlace = (place, count) => Array.isArray(place) && place[0] >= 0 && place[0] < count && BEAM_PLACES[place[1]] !== undefined;
export function readBeam(value) {
    const { start, stop, hold, repeats, times, count, flares, draws: stored } = value;
    if (!isSpan(start) || ![stop, hold].every((span) => span === undefined || isSpan(span)))
        return null;
    if (!Array.isArray(times) || times.length < 2 || !times.every(Number.isFinite))
        return null;
    if (typeof count !== 'number' || !(count > 0) || !Array.isArray(flares))
        return null;
    const draws = readEffectDraws(stored);
    if (!draws)
        return null;
    const fits = layersOf(draws).every(({ place, moves, far, long }) => isPlace(place, count) && [moves, far, long].every((rows) => movesFit(rows, times.length)));
    const shown = flares.every(({ place, rows, far, long }) => isPlace(place, count) &&
        rows !== undefined &&
        [rows, far, long].every((some) => rowsFit(some, times.length, FLARE_FLOATS)));
    if (!fits || !shown)
        return null;
    return {
        start,
        ...(stop ? { stop } : {}),
        ...(hold ? { hold } : {}),
        repeats: repeats === true,
        times,
        count,
        draws,
        flares,
    };
}
export function readShipBeam(value) {
    const { paced, bounds } = value;
    if (typeof paced !== 'boolean' || typeof bounds !== 'number' || !(bounds > 0))
        return null;
    const beam = readBeam(value);
    return beam && beam.count === 1 && beam.start[1] > beam.start[0] ? { beam, paced, bounds } : null;
}
export const beamSeconds = ({ start, stop, hold, repeats }) => ({
    opens: repeats || hold ? 0 : start[1] - start[0],
    closes: stop ? stop[1] - stop[0] : 0,
});
export function beamTime({ start, stop, hold, repeats }, { since, ended, cycle }) {
    if (ended !== null && stop)
        return Math.min(stop[0] + ended, stop[1]);
    const open = since - (start[1] - start[0]);
    if (hold && hold[1] > hold[0] && open > 0)
        return hold[0] + (open % (hold[1] - hold[0]));
    return Math.min(start[0] + (repeats && cycle > 0 ? since % cycle : since), start[1]);
}
const LEAST = 1e-5;
function turnedToward([x, y, z]) {
    if (z < LEAST - 1)
        return [
            [1, 0, 0],
            [0, -1, 0],
            [0, 0, -1],
        ];
    const share = 1 / (1 + z);
    return [
        [1 - x * x * share, -x * y * share, -x],
        [-x * y * share, 1 - y * y * share, -y],
        [x, y, z],
    ];
}
const times = (axis, scale) => axis.map((value) => value * scale);
export function placings(from, to, scale) {
    const away = to.map((value, i) => value - from[i]);
    const length = Math.hypot(...away) || LEAST;
    const [across, up, ahead] = turnedToward(times(away, 1 / length));
    const back = times(ahead, -1);
    const [behindAcross, behindUp] = [times(across, -1), up];
    const middle = from.map((value, i) => (value + to[i]) / 2);
    return {
        length,
        places: [
            { axes: [across, up, ahead], at: from },
            { axes: [behindAcross, behindUp, times(back, length / scale)], at: middle },
            { axes: [behindAcross, behindUp, back], at: to },
        ],
    };
}
const SCREENWARD = 1.5;
function put({ axes: [across, up, ahead], at }, row, from, moved) {
    const [x, y, z] = [row[from], row[from + 1], row[from + 2]];
    for (let i = 0; i < 3; i++)
        row[from + i] = across[i] * x + up[i] * y + ahead[i] * z + (moved ? at[i] : 0);
}
export function loadedBeam({ flares }, draws, scale) {
    const { meshes, ...lists } = scaledDraws(draws, scale);
    const framed = Object.entries(lists).map(([name, list]) => [
        name,
        list.map((layer) => ({
            ...layer,
            moves: { ...layer.moves, frame: layer.moves?.frame ?? [layer.frame] },
        })),
    ]);
    return { ...Object.fromEntries(framed), meshes, flares: flares.map(({ rows }) => rows[0]) };
}
const HALO_AT = 17;
const TURNED_AT = 18;
function poseFlare(row, placing, scale) {
    for (const i of [0, 1, 2, 3, 4, 12, 13, 14])
        row[i] = row[i] * scale;
    put(placing, row, 0, true);
    if (row[TURNED_AT] > 0)
        for (const i of [8, 9, 10])
            row[i] = row[i] * scale;
    else if (row[HALO_AT] > 0)
        put(placing, row, 8, false);
}
const share = (value, from, to) => (value - from) / (to - from);
export const reachOf = (distance, length) => ({
    far: Math.min(1, Math.max(0, share(distance, BEAM_REACH.near, BEAM_REACH.far))),
    long: share(length, BEAM_REACH.short, BEAM_REACH.long),
});
export function poseBeam({ times: moments, flares }, layers, rows, time, reach, scale, places) {
    poseLayers(layers, moments, time, reach);
    for (const { place, facing, frameNow, origin } of layers) {
        const placing = places[place[0]][place[1]];
        put(placing, origin, 0, true);
        if (facing < SCREENWARD)
            for (const from of [0, 3, 6])
                put(placing, frameNow, from, false);
    }
    const at = momentAt(moments, time);
    flares.forEach(({ place, rows: own, far, long }, n) => {
        const row = rows.subarray(n * FLARE_FLOATS, (n + 1) * FLARE_FLOATS);
        for (let i = 0; i < FLARE_FLOATS; i++)
            row[i] = at(own, i) + at(far, i) * reach.far + at(long, i) * reach.long;
        poseFlare(row, places[place[0]][place[1]], scale);
    });
}

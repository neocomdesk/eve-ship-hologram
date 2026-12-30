import { createLive } from "./live.js";
export const SPARE_LIGHTS = 64;
export const MAX_POINT_LIGHTS = 4095 - SPARE_LIGHTS;
export const MAX_LIGHT_PROFILES = 32;
export const PROFILE_SAMPLES = 32;
export const LIGHT_FLOATS = 7;
const SPOT_FLOATS = 12;
const RIDER_FLOATS = 13;
const PLANE_FLOATS = 8;
const AIM_FLOATS = 4;
const OMNI = [0, 0, 0, -1];
const ROUND = [0, 0, 0, 0];
const MOST_GLOW = 0.8;
export const ENGINE_LAMP = -1;
export const MOST_ENGINE_GAIN = 4;
export const glowShare = (inner = 0) => 1 - Math.min(Math.max(inner, 0), MOST_GLOW);
const finite = (value) => typeof value === 'number' && isFinite(value);
function readProfiles(cones) {
    const profiles = cones?.profiles;
    if (!Array.isArray(profiles) || profiles.length > MAX_LIGHT_PROFILES)
        return null;
    const read = profiles.filter((curve) => Array.isArray(curve) &&
        curve.length === PROFILE_SAMPLES &&
        curve.every((value) => finite(value) && value >= 0));
    return read.length === profiles.length ? read : null;
}
function aimAt(cones, index, profiles) {
    const aims = cones?.aims;
    if (!Array.isArray(aims))
        return OMNI;
    const aim = aims.slice(index * AIM_FLOATS, (index + 1) * AIM_FLOATS);
    if (aim.length !== AIM_FLOATS || !aim.every(finite))
        return OMNI;
    const [x, y, z, profile] = aim;
    const length = Math.hypot(x, y, z);
    if (!Number.isInteger(profile) || profile < 0 || profile >= profiles || length < 0.5)
        return OMNI;
    return [x / length, y / length, z / length, profile];
}
function innerAt(inners, index, count) {
    if (!Array.isArray(inners) || inners.length !== count)
        return 0;
    const inner = inners[index];
    return finite(inner) && (inner > 0 || inner === ENGINE_LAMP) ? inner : 0;
}
const shedsLight = (radius, hue) => radius > 0 && hue.every((value) => value >= 0) && hue.some((value) => value > 0);
function pointLit(entry, cones, inners) {
    if (!Array.isArray(entry) || entry.length % LIGHT_FLOATS !== 0)
        return [];
    const lit = [];
    const curves = readProfiles(cones) ?? [];
    for (let at = 0; at < entry.length; at += LIGHT_FLOATS) {
        const light = entry.slice(at, at + LIGHT_FLOATS);
        if (!light.every(finite))
            continue;
        const [, , , radius = 0, ...hue] = light;
        if (!shedsLight(radius, hue))
            continue;
        const [x = 0, y = 0, z = 0, profile = -1] = aimAt(cones, at / LIGHT_FLOATS, curves.length);
        const inner = innerAt(inners, at / LIGHT_FLOATS, entry.length / LIGHT_FLOATS);
        lit.push({
            row: at / LIGHT_FLOATS,
            spot: light.slice(0, 4),
            hue,
            aim: [x, y, z, -1],
            spread: ROUND,
            inner,
            ...(profile < 0 ? {} : { curve: curves[profile] }),
        });
    }
    return lit;
}
function spotLit(entry, inners, cones, floats = SPOT_FLOATS) {
    if (!Array.isArray(entry) || entry.length % floats !== 0)
        return [];
    const lit = [];
    const curves = readProfiles(cones) ?? [];
    const of = cones?.of;
    for (let at = 0; at < entry.length; at += floats) {
        const light = entry.slice(at, at + floats);
        if (!light.every(finite))
            continue;
        const [x, y, z, radius = 0, r = 0, g = 0, b = 0, ax = 0, ay = 0, az = 0, outer = 0, inner = 0] = light;
        const part = light[SPOT_FLOATS];
        const length = Math.hypot(ax, ay, az);
        if (!shedsLight(radius, [r, g, b]) || length < 0.5)
            continue;
        if (part !== undefined && !(Number.isInteger(part) && part > 0))
            continue;
        const curve = Array.isArray(of) ? curves[of[at / floats]] : undefined;
        lit.push({
            row: at / floats,
            spot: [x, y, z, radius],
            hue: [r, g, b],
            aim: [ax / length, ay / length, az / length, -1],
            spread: [outer, inner, 0, 0],
            inner: innerAt(inners, at / floats, entry.length / floats),
            ...(part === undefined ? {} : { part }),
            ...(curve ? { curve } : {}),
        });
    }
    return lit;
}
function planeLit(entry, inners) {
    if (!Array.isArray(entry) || entry.length % PLANE_FLOATS !== 0)
        return [];
    const lit = [];
    for (let at = 0; at < entry.length; at += PLANE_FLOATS) {
        const light = entry.slice(at, at + PLANE_FLOATS);
        if (!light.every(finite))
            continue;
        const [x = 0, y = 0, z = 0, radius = 0, r = 0, g = 0, b = 0, part = 0] = light;
        if (!shedsLight(radius, [r, g, b]) || !Number.isInteger(part) || part < 0)
            continue;
        lit.push({
            row: at / PLANE_FLOATS,
            spot: [x, y, z, radius],
            hue: [r, g, b],
            aim: OMNI,
            spread: ROUND,
            inner: innerAt(inners, at / PLANE_FLOATS, entry.length / PLANE_FLOATS),
            ...(part > 0 ? { part } : {}),
        });
    }
    return lit;
}
function waving(lit, waves, signals) {
    if (!Array.isArray(waves) || !Array.isArray(signals))
        return lit;
    const byRow = new Map(waves.flatMap((wave) => {
        if (!Array.isArray(wave) || !wave.every(finite))
            return [];
        const [row, offset, ...terms] = wave;
        const sum = Array.from({ length: terms.length >> 1 }, (_, i) => [
            '*',
            signals[terms[i * 2]],
            terms[i * 2 + 1],
        ]).reduce((total, term) => ['+', total, term], offset);
        return row !== undefined && Array.isArray(sum) ? [[row, sum]] : [];
    }));
    return lit.map((light) => {
        const wave = light.row === undefined ? undefined : byRow.get(light.row);
        return wave ? { ...light, wave } : light;
    });
}
const brightest = (lit) => Math.max(...lit.hue) * glowShare(lit.inner);
function packedLights(shown) {
    const four = () => new Float32Array((shown.length + SPARE_LIGHTS) * 4);
    const [spots, hues, aims, spreads] = [four(), four(), four(), four()];
    const profiles = new Float32Array(MAX_LIGHT_PROFILES * PROFILE_SAMPLES);
    const held = [];
    const profileOf = (curve) => {
        const key = JSON.stringify(curve);
        const known = held.indexOf(key);
        if (known >= 0)
            return known;
        if (held.length === MAX_LIGHT_PROFILES)
            return -1;
        profiles.set(curve, held.length * PROFILE_SAMPLES);
        return held.push(key) - 1;
    };
    const riders = [];
    const signals = [];
    const writes = [];
    shown.forEach(({ spot, hue, aim: [x = 0, y = 0, z = 0], spread, inner, part, curve, wave }, i) => {
        const aim = [x, y, z, curve ? profileOf(curve) : -1];
        spots.set(spot, i * 4);
        hues.set(hue, i * 4);
        aims.set(aim, i * 4);
        spreads.set([spread[0], spread[1], part ? 1 : 0, inner], i * 4);
        if (part)
            riders.push({ slot: i, part, spot: spot.slice(0, 3), aim: aim.slice(0, 3) });
        if (!wave)
            return;
        const signal = signals.push(wave) - 1;
        hue.forEach((held, axis) => writes.push({ into: hues, at: i * 4 + axis, signal, scale: held, offset: 0, held }));
    });
    const live = writes.length > 0 ? createLive([{ signals, writes }]) : null;
    return { count: shown.length, spots, hues, aims, profiles, spreads, riders, live };
}
export function packPointLights(entry, cones, spotEntry, riderEntry, planeEntry, extraEntry, inners = {}, spotCones = {}, waves = {}) {
    const { signals } = waves;
    const spotted = [
        ...waving(spotLit(spotEntry, inners.spots, spotCones.spots), waves.spots, signals),
        ...spotLit(riderEntry, inners.riders, spotCones.riders, RIDER_FLOATS),
    ];
    const lit = [...waving(pointLit(entry, cones, inners.points), waves.points, signals), ...spotted];
    const own = (spotted.length > 0 ? lit.toSorted((a, b) => brightest(b) - brightest(a)) : lit).slice(0, MAX_POINT_LIGHTS);
    const added = [
        ...waving(planeLit(planeEntry, inners.planes), waves.planes, signals),
        ...pointLit(extraEntry, null, inners.extra),
    ];
    const shown = [...own, ...added.slice(0, MAX_POINT_LIGHTS - own.length)];
    return packedLights(shown);
}
export function addGlows({ count, spots, hues, aims, spreads }, glows) {
    const added = glows.slice(0, SPARE_LIGHTS);
    added.forEach(({ spot, hue, inner }, i) => {
        const at = (count + i) * 4;
        spots.set(spot, at);
        hues.set(hue, at);
        aims.set(OMNI, at);
        spreads.set([0, 0, 0, inner], at);
    });
    return count + added.length;
}
function unpacked(lights) {
    const four = (from, i) => [...from.subarray(i * 4, i * 4 + 4)];
    const riders = new Map(lights.riders.map((rider) => [rider.slot, rider]));
    return Array.from({ length: lights.count }, (_, i) => {
        const rider = riders.get(i);
        const [x = 0, y = 0, z = 0, radius = 0] = four(lights.spots, i);
        const [ax = 0, ay = 0, az = 0, profile = -1] = four(lights.aims, i);
        const curve = lights.profiles.subarray(profile * PROFILE_SAMPLES, (profile + 1) * PROFILE_SAMPLES);
        return {
            spot: [...(rider?.spot ?? [x, y, z]), radius],
            aim: [...(rider?.aim ?? [ax, ay, az]), -1],
            hue: four(lights.hues, i).slice(0, 3),
            spread: four(lights.spreads, i),
            inner: lights.spreads[i * 4 + 3],
            ...(profile < 0 ? {} : { curve: [...curve] }),
            ...(rider ? { part: rider.part } : {}),
        };
    });
}
export function pointLightFade(from, to) {
    const slots = new Map();
    const shown = [];
    const slotsOf = (lights) => unpacked(lights).map((light) => {
        const { spot, aim, spread, part, curve } = light;
        const place = JSON.stringify([spot, aim, spread, part, curve]);
        if (!slots.has(place))
            slots.set(place, shown.push(light) - 1);
        return slots.get(place);
    });
    const lists = [
        { lights: from, slots: slotsOf(from) },
        { lights: to, slots: slotsOf(to) },
    ];
    const packed = packedLights(shown.slice(0, MAX_POINT_LIGHTS));
    const { hues, count } = packed;
    let mixed = 0;
    const mix = () => {
        hues.fill(0, 0, count * 4);
        for (const { lights, slots: into } of lists) {
            const share = lights === from ? 1 - mixed : mixed;
            into.forEach((slot, i) => {
                if (slot >= count)
                    return;
                for (let axis = 0; axis < 3; axis++)
                    hues[slot * 4 + axis] = hues[slot * 4 + axis] + lights.hues[i * 4 + axis] * share;
            });
        }
    };
    const waves = lists.flatMap(({ lights }) => lights.live ?? []);
    const live = {
        apply(time) {
            const moved = waves.filter((wave) => wave.apply(time)).length > 0;
            if (moved)
                mix();
            return moved;
        },
    };
    const faded = { ...packed, live: waves.length > 0 ? live : null };
    return (along) => {
        mixed = along;
        mix();
        return faded;
    };
}
function turned(turns, part, [px, py, pz]) {
    const x = turns[part * 4];
    const y = turns[part * 4 + 1];
    const z = turns[part * 4 + 2];
    const w = turns[part * 4 + 3];
    const cx = y * pz - z * py + w * px;
    const cy = z * px - x * pz + w * py;
    const cz = x * py - y * px + w * pz;
    return [
        px + 2 * (y * cz - z * cy),
        py + 2 * (z * cx - x * cz),
        pz + 2 * (x * cy - y * cx),
    ];
}
export function placeRiderLamps({ spots, aims, riders }, { turns, shifts }, centre, size) {
    for (const { slot, part, spot, aim } of riders) {
        if (part * 4 + 3 >= turns.length)
            continue;
        const placed = turned(turns, part, spot.map((value, axis) => value * size + centre[axis]));
        for (let axis = 0; axis < 3; axis++)
            spots[slot * 4 + axis] = (placed[axis] + shifts[part * 3 + axis] - centre[axis]) / size;
        aims.set(turned(turns, part, aim), slot * 4);
    }
}

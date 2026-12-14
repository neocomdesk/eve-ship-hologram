export const MAX_POINT_LIGHTS = 32;
export const MAX_LIGHT_PROFILES = 4;
export const PROFILE_SAMPLES = 32;
export const POINT_KNEE = 0.55;
export const POINT_PEAK = 0.8;
const LIGHT_FLOATS = 7;
const SPOT_FLOATS = 12;
const AIM_FLOATS = 4;
const OMNI = [0, 0, 0, -1];
const ROUND = [0, 0, 0, 0];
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
const shedsLight = (radius, hue) => radius > 0 && hue.every((value) => value >= 0) && hue.some((value) => value > 0);
function pointLit(entry, cones, profiles) {
    if (!Array.isArray(entry) || entry.length % LIGHT_FLOATS !== 0)
        return [];
    const lit = [];
    for (let at = 0; at < entry.length; at += LIGHT_FLOATS) {
        const light = entry.slice(at, at + LIGHT_FLOATS);
        if (!light.every(finite))
            continue;
        const [, , , radius = 0, ...hue] = light;
        if (!shedsLight(radius, hue))
            continue;
        const aim = aimAt(cones, at / LIGHT_FLOATS, profiles);
        lit.push({ spot: light.slice(0, 4), hue, aim, spread: ROUND });
    }
    return lit;
}
function spotLit(entry) {
    if (!Array.isArray(entry) || entry.length % SPOT_FLOATS !== 0)
        return [];
    const lit = [];
    for (let at = 0; at < entry.length; at += SPOT_FLOATS) {
        const light = entry.slice(at, at + SPOT_FLOATS);
        if (!light.every(finite))
            continue;
        const [x, y, z, radius = 0, r = 0, g = 0, b = 0, ax = 0, ay = 0, az = 0, outer = 0, inner = 0] = light;
        const length = Math.hypot(ax, ay, az);
        if (!shedsLight(radius, [r, g, b]) || length < 0.5)
            continue;
        lit.push({
            spot: [x, y, z, radius],
            hue: [r, g, b],
            aim: [ax / length, ay / length, az / length, -1],
            spread: [outer, inner, 0, 0],
        });
    }
    return lit;
}
const brightest = (lit) => Math.max(...lit.hue);
export function packPointLights(entry, cones, spotEntry) {
    const lights = MAX_POINT_LIGHTS * 4;
    const block = new Float32Array(lights * 4 + MAX_LIGHT_PROFILES * PROFILE_SAMPLES);
    const spots = block.subarray(0, lights);
    const hues = block.subarray(lights, lights * 2);
    const aims = block.subarray(lights * 2, lights * 3);
    const profiles = block.subarray(lights * 3, block.length - lights);
    const spreads = block.subarray(block.length - lights);
    const curves = readProfiles(cones) ?? [];
    curves.forEach((curve, i) => profiles.set(curve, i * PROFILE_SAMPLES));
    const spotted = spotLit(spotEntry);
    const lit = [...pointLit(entry, cones, curves.length), ...spotted];
    const shown = (spotted.length > 0 ? lit.toSorted((a, b) => brightest(b) - brightest(a)) : lit).slice(0, MAX_POINT_LIGHTS);
    shown.forEach(({ spot, hue, aim, spread }, i) => {
        spots.set(spot, i * 4);
        hues.set(hue, i * 4);
        aims.set(aim, i * 4);
        spreads.set(spread, i * 4);
    });
    return { count: shown.length, block, spots, hues, aims, profiles, spreads };
}
export function cappedLight(shed) {
    const most = Math.max(...shed);
    if (most <= POINT_KNEE)
        return [...shed];
    const room = POINT_PEAK - POINT_KNEE;
    const scale = (POINT_KNEE + room * (1 - Math.exp((POINT_KNEE - most) / room))) / most;
    return shed.map((value) => value * scale);
}

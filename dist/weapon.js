import { fillRuns } from "./areaDraws.js";
import { beamSeconds, readBeam } from "./beam.js";
import { MAX_TURRET_BONES } from "./pose.js";
import { isWeaponKind, WEAPON_CONSTANTS, weaponMaps } from "./weaponKinds.js";
const numbers = (value, least = 0) => Array.isArray(value) && value.length >= least && value.every(Number.isFinite);
const rows = (value, least) => Array.isArray(value) && value.length > 0 && value.every((row) => numbers(row, least));
const isClip = (clip, bones) => !!clip &&
    Number.isFinite(clip.duration) &&
    clip.duration > 0 &&
    clip.steps > 0 &&
    Array.isArray(clip.tracks) &&
    clip.tracks.length === bones &&
    clip.tracks.every(([turns, shifts]) => rows(turns, 5) && rows(shifts, 4));
function isRig(rig) {
    if (!rig || !rows(rig.bones, 3) || !rows(rig.parts, 7) || !numbers(rig.muzzles, 1))
        return false;
    const { length } = rig.bones;
    return (rig.parts.length <= MAX_TURRET_BONES &&
        rig.bones.every(([parent], i) => parent >= -1 && parent < i) &&
        [...rig.parts.map(([bone]) => bone), ...rig.muzzles].every((bone) => bone >= 0 && bone < length) &&
        isClip(rig.active, length) &&
        Array.isArray(rig.fires) &&
        rig.fires.length > 0 &&
        rig.fires.every((clip) => isClip(clip, length)));
}
const isBeam = (look) => look?.kind === 'beam';
function beamLook(stored) {
    const beam = readBeam(stored);
    if (!beam)
        return null;
    const stretches = Array.from({ length: beam.count }, () => ({
        delay: 0,
        quads: 0,
        constants: [],
        curves: [],
    }));
    return { kind: 'beam', loops: true, maps: [], stretches, beam };
}
function isLook(look) {
    if (!look || !isWeaponKind(look.kind))
        return false;
    const constants = WEAPON_CONSTANTS[look.kind].length;
    return (Array.isArray(look.maps) &&
        look.maps.length === weaponMaps(look.kind).length &&
        look.maps.every((map) => typeof map === 'string' || numbers(map, 2)) &&
        Array.isArray(look.stretches) &&
        look.stretches.length > 0 &&
        look.stretches.every(({ constants: values, curves }) => rows(values, 4) && values.length === constants && Array.isArray(curves)));
}
export function readWeapon(value) {
    const weapon = value;
    if (typeof weapon !== 'object' || weapon === null)
        return null;
    const { aim, cycle } = weapon;
    const look = isBeam(weapon.look)
        ? beamLook(weapon.look)
        : isLook(weapon.look)
            ? weapon.look
            : null;
    return look &&
        isRig(weapon.rig) &&
        numbers(aim?.pitch, 4) &&
        Array.isArray(aim.arms) &&
        Number.isFinite(aim.height) &&
        numbers(cycle, 2)
        ? look === weapon.look
            ? weapon
            : { ...weapon, look }
        : null;
}
export function gunVertices({ vertices }, count) {
    const parts = new Uint8Array(count);
    return fillRuns(vertices, parts, 0, count) ? parts : null;
}
export function keyedValue(keys, time) {
    const first = keys[0];
    if (!first)
        return 0;
    const last = keys[keys.length - 1];
    if (time <= first[0])
        return first[1];
    if (time >= last[0])
        return last[1];
    let next = 1;
    while (keys[next][0] <= time)
        next += 1;
    const [from, to] = [keys[next - 1], keys[next]];
    const length = to[0] - from[0];
    const along = (time - from[0]) / length;
    const [start, end] = [from[1], to[1]];
    if (from[4] === 0)
        return start;
    if (from[4] === 1)
        return start + (end - start) * along;
    const square = along * along;
    const cube = square * along;
    return ((2 * cube - 3 * square + 1) * start +
        (cube - 2 * square + along) * from[3] * length +
        (3 * square - 2 * cube) * end +
        (cube - square) * to[2] * length);
}
const EVERY = -1;
export function playedLook({ stretches, }) {
    const played = stretches.map(({ constants, light }) => ({
        time: 0,
        constants: new Float32Array(constants.flat()),
        light: light ? { brightness: light.brightness, color: [...light.color] } : null,
    }));
    return function at(since) {
        stretches.forEach(({ delay, curves }, i) => {
            const time = since - delay;
            played[i].time = time;
            for (const { at: other = i, to, column, scale, keys, value } of curves) {
                const target = played[other];
                if (!target)
                    continue;
                const values = value ?? keys.map((channel) => keyedValue(channel, time));
                if (to === 'brightness') {
                    if (target.light)
                        target.light.brightness = values[0] * scale;
                }
                else if (to === 'color') {
                    if (target.light)
                        target.light.color = values.slice(0, 3).map((part) => part * scale);
                }
                else if (column === undefined) {
                    values.forEach((part, k) => (target.constants[to * 4 + k] = part * scale));
                }
                else if (column === EVERY) {
                    target.constants.fill(values[0] * scale, to * 4, to * 4 + 4);
                }
                else
                    target.constants[to * 4 + column] = values[0] * scale;
            }
        });
        return played;
    };
}
const lastKey = (keys) => Math.max(0, ...(keys ?? []).map((channel) => channel[channel.length - 1]?.[0] ?? 0));
export const loopEnds = ({ beam }) => beam ? beamSeconds(beam) : { opens: 0, closes: 0 };
export function lookSeconds({ kind, stretches, duration }) {
    if (kind === 'beam')
        return 0;
    if (duration !== undefined)
        return duration;
    const names = WEAPON_CONSTANTS[kind];
    const longest = stretches.map(({ constants, curves, delay }) => {
        const shots = constants[names.indexOf('Shots')];
        const flashes = constants[names.indexOf('Flashes')];
        const tail = shots && kind !== 'projectile' && shots[3] > 0 ? 1 / shots[3] : 0;
        return Math.max(delay + (shots && kind !== 'projectile' ? shots[1] + tail : 0), flashes ? delay + shots[0] + flashes[1] : 0, ...curves.map(({ keys }) => delay + lastKey(keys)));
    });
    return Math.max(...longest);
}

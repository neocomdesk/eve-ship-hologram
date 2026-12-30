export const MAX_EMITTER_PARTICLES = 4096;
export const EMITTER_BURST_FLOATS = 10;
const FILE_NAME = /^[\w.-]+$/;
const MAX_EMITTERS = 256;
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const numbers = (value, length) => Array.isArray(value) && value.length === length && value.every(finite);
const lengths = {
    gpu: { direction: 3, cone: 2, sizes: 3, colours: 16, turbulence: 2 },
    sprite: {
        basis: 9,
        spawn: 3,
        aim: 9,
        radius: 2,
        phi: 2,
        theta: 2,
        size: 4,
        turn: 2,
        spin: 2,
        cell: 2,
        mass: 2,
        colours: 16,
        factors: 4,
        distance: 4,
    },
};
lengths.mask = { ...lengths.sprite, layers: 12 };
delete lengths.mask.distance;
const scalars = {
    gpu: ['radius', 'variance', 'exponent', 'tile', 'gravity'],
    sprite: ['midpoint', 'ramp'],
    mask: ['midpoint', 'ramp'],
};
const MAPS = { gpu: 2, sprite: 1, mask: 3 };
export function isEmitter(value) {
    if (typeof value !== 'object' || value === null)
        return false;
    const emitter = value;
    const kind = emitter.kind;
    if (!(kind in MAPS))
        return false;
    const { maps, burst, start, attractor, push } = emitter;
    return (Object.entries(lengths[kind]).every(([name, length]) => numbers(emitter[name], length)) &&
        [...scalars[kind], 'stretch', 'drag'].every((name) => finite(emitter[name])) &&
        numbers(emitter.at, 3) &&
        numbers(emitter.life, 2) &&
        numbers(emitter.speed, 2) &&
        finite(emitter.rate) &&
        emitter.rate > 0 &&
        finite(emitter.slots) &&
        emitter.slots >= 1 &&
        emitter.slots <= MAX_EMITTER_PARTICLES &&
        (burst === undefined ||
            (numbers(burst, EMITTER_BURST_FLOATS) && burst[0] > 0)) &&
        (start === undefined || (finite(start) && start >= 0 && burst !== undefined)) &&
        (attractor === undefined || numbers(attractor, 4)) &&
        (push === undefined || numbers(push, 3)) &&
        Array.isArray(maps) &&
        maps.length === MAPS[kind] &&
        maps.every((file) => typeof file === 'string' && FILE_NAME.test(file)));
}
export function readEmitters(entry) {
    const given = entry;
    const { centre, size, emitters } = given ?? {};
    if (!numbers(centre, 3) || !finite(size) || !(size > 0))
        return { centre: [0, 0, 0], size: 1, emitters: [] };
    const valid = Array.isArray(emitters) && emitters.length <= MAX_EMITTERS;
    return {
        centre: centre,
        size,
        emitters: valid ? emitters.filter(isEmitter) : [],
    };
}
export function withFired(rest, fired) {
    if (fired.emitters.length === 0)
        return rest;
    const { centre, size } = rest.emitters.length > 0 ? rest : fired;
    return { centre, size, emitters: [...rest.emitters, ...fired.emitters] };
}
export function firedClock(emitter, since) {
    if (emitter.start === undefined)
        return since;
    const [period, length] = emitter.burst;
    const local = since - emitter.start;
    if (local <= 0 || local % period > length + Math.max(...emitter.life))
        return null;
    return local + period - length;
}
export const emitterFiles = ({ emitters }) => emitters.flatMap((emitter) => emitter.maps);
export function withEmitterMaps(set, loaded) {
    return {
        ...set,
        emitters: set.emitters.flatMap((emitter) => {
            const maps = emitter.maps.flatMap((file) => loaded(file) ?? []);
            return maps.length === emitter.maps.length ? [{ ...emitter, maps }] : [];
        }),
    };
}

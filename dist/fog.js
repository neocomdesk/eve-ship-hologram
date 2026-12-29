export const FOG_FLOATS = 32;
export const BURST_FLOATS = 12;
export const FOG_INSTANCE_FLOATS = FOG_FLOATS + 4 + BURST_FLOATS;
export const MAX_FOG_PARTICLES = 256;
export const MASK_COLOURS = 32;
const SLOTS = FOG_FLOATS - 1;
const RATE = 20;
const LIVES = [21, 22];
const MAX_FOG_DRAWS = 16;
const BURST_LENGTH = 10;
const FILE_NAME = /^[\w.-]+$/;
const numbers = (value, length) => Array.isArray(value) &&
    (length === undefined || value.length === length) &&
    value.every((part) => typeof part === 'number' && Number.isFinite(part));
const fileName = (value) => typeof value === 'string' && FILE_NAME.test(value);
function hasEmitters(draw) {
    const { emitters, bursts, drag } = draw;
    return (Array.isArray(emitters) &&
        emitters.every((emitter) => numbers(emitter, FOG_FLOATS) &&
            emitter[SLOTS] >= 1 &&
            emitter[RATE] > 0 &&
            emitter[LIVES[0]] >= 0 &&
            emitter[LIVES[1]] > 0) &&
        (bursts === undefined ||
            (Array.isArray(bursts) &&
                bursts.length === emitters.length &&
                bursts.every((burst) => numbers(burst) &&
                    (burst.length === 0 || (burst.length === BURST_LENGTH && burst[0] > 0))))) &&
        (drag === undefined || (typeof drag === 'number' && Number.isFinite(drag) && drag >= 0)));
}
function isFogDraw(value) {
    if (typeof value !== 'object' || value === null)
        return false;
    const draw = value;
    return (Array.isArray(draw.maps) &&
        draw.maps.length === 2 &&
        draw.maps.every(fileName) &&
        numbers(draw.atlas, 2) &&
        draw.atlas.every((cells) => cells >= 1) &&
        typeof draw.brightness === 'number' &&
        (draw.look === undefined || numbers(draw.look, 5)) &&
        (draw.flow === undefined || fileName(draw.flow)) &&
        (draw.glow === undefined || (fileName(draw.glow) && numbers(draw.glowLook, 3))) &&
        hasEmitters(draw));
}
function isMaskDraw(value) {
    if (typeof value !== 'object' || value === null)
        return false;
    const draw = value;
    return (Array.isArray(draw.maps) &&
        draw.maps.length === 3 &&
        draw.maps.every(fileName) &&
        numbers(draw.colours, MASK_COLOURS) &&
        hasEmitters(draw));
}
export function readFog(entry) {
    const draws = entry?.draws;
    return Array.isArray(draws) && draws.length <= MAX_FOG_DRAWS && draws.every(isFogDraw)
        ? draws
        : [];
}
export function readFlames(entry) {
    const masks = entry?.masks ?? [];
    const valid = Array.isArray(masks) && masks.length <= MAX_FOG_DRAWS && masks.every(isMaskDraw);
    return { draws: readFog(entry), masks: valid ? masks : [] };
}
export const particleFiles = ({ draws, masks }) => [
    ...draws.flatMap((draw) => [
        ...draw.maps,
        ...(draw.flow ? [draw.flow] : []),
        ...(draw.glow ? [draw.glow] : []),
    ]),
    ...masks.flatMap((draw) => draw.maps),
];
export function packFog(draws, carried = 0) {
    const rows = [];
    const groups = [];
    const held = () => rows.length / FOG_INSTANCE_FLOATS;
    let seed = 0;
    for (const draw of draws) {
        const first = held();
        draw.emitters.forEach((emitter, i) => {
            seed += 1;
            const burst = draw.bursts?.[i] ?? [];
            const curve = [...burst, ...Array(BURST_FLOATS - burst.length).fill(0)];
            const slots = Math.min(emitter[SLOTS], MAX_FOG_PARTICLES - carried - held());
            for (let slot = 0; slot < slots; slot++)
                rows.push(...emitter, slot, slots, seed, 0, ...curve);
        });
        const count = held() - first;
        if (count > 0)
            groups.push({ first: carried + first, count, draw });
    }
    return { instances: new Float32Array(rows), groups };
}
export function slowFrames(limitMs = 40, frames = 90) {
    let total = 0;
    let seen = 0;
    return (elapsedMs) => {
        if (elapsedMs <= 0 || elapsedMs > 1000)
            return false;
        total += elapsedMs;
        seen += 1;
        if (seen < frames)
            return false;
        const slow = total / seen > limitMs;
        total = 0;
        seen = 0;
        return slow;
    };
}
export function particleShedding(fadeSeconds, gone = {}) {
    const groups = {
        emitters: { held: false, ends: null },
        fog: { held: false, ends: null },
    };
    const remaining = (name, seconds) => {
        const group = groups[name];
        if (group.held && group.ends !== null && seconds >= group.ends) {
            group.held = false;
            gone[name]?.();
        }
        if (!group.held)
            return 0;
        return group.ends === null ? 1 : Math.min(1, (group.ends - seconds) / fadeSeconds);
    };
    return {
        reset(emitters, fog) {
            groups.emitters = { held: emitters, ends: null };
            groups.fog = { held: fog, ends: null };
        },
        shed(seconds) {
            remaining('emitters', seconds);
            const group = groups.emitters.held ? groups.emitters : groups.fog;
            group.ends ??= seconds + fadeSeconds;
        },
        left: (seconds) => ({
            emitters: remaining('emitters', seconds),
            fog: remaining('fog', seconds),
        }),
        get any() {
            return groups.emitters.held || groups.fog.held;
        },
    };
}

export const FOG_FLOATS = 32;
export const FOG_INSTANCE_FLOATS = FOG_FLOATS + 4;
export const MAX_FOG_PARTICLES = 256;
const SLOTS = FOG_FLOATS - 1;
const numbers = (value, length) => Array.isArray(value) &&
    (length === undefined || value.length === length) &&
    value.every((part) => typeof part === 'number' && Number.isFinite(part));
function isFogDraw(value) {
    if (typeof value !== 'object' || value === null)
        return false;
    const draw = value;
    return (Array.isArray(draw.maps) &&
        draw.maps.length === 2 &&
        draw.maps.every((map) => typeof map === 'string') &&
        numbers(draw.atlas, 2) &&
        draw.atlas.every((cells) => cells >= 1) &&
        typeof draw.brightness === 'number' &&
        Array.isArray(draw.emitters) &&
        draw.emitters.every((emitter) => numbers(emitter, FOG_FLOATS) && emitter[SLOTS] >= 1));
}
export function readFog(entry) {
    const draws = entry?.draws;
    return Array.isArray(draws) && draws.every(isFogDraw) ? draws : [];
}
export function packFog(draws) {
    const rows = [];
    const groups = [];
    let seed = 0;
    for (const { maps, atlas, brightness, emitters } of draws) {
        const first = rows.length / FOG_INSTANCE_FLOATS;
        for (const emitter of emitters) {
            seed += 1;
            const slots = Math.min(emitter[SLOTS], MAX_FOG_PARTICLES - rows.length / FOG_INSTANCE_FLOATS);
            for (let slot = 0; slot < slots; slot++)
                rows.push(...emitter, slot, slots, seed, 0);
        }
        const count = rows.length / FOG_INSTANCE_FLOATS - first;
        if (count > 0)
            groups.push({ first, count, maps, atlas, brightness });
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

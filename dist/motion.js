const MOTION_MAPS = 3;
const numbers = (value, length) => Array.isArray(value) && value.length === length && value.every((one) => typeof one === 'number');
function isLoop(value) {
    const { length, rows } = (value ?? {});
    return (typeof length === 'number' &&
        length > 0 &&
        Array.isArray(rows) &&
        rows.length > 1 &&
        rows.every((row) => numbers(row, 2)));
}
export function isMotion(value) {
    const motion = value;
    return (Array.isArray(motion?.maps) &&
        motion.maps.length === MOTION_MAPS &&
        motion.maps.every((map) => typeof map === 'string') &&
        numbers(motion.atlas, 4) &&
        numbers(motion.colors, 4) &&
        [motion.time, motion.interpolate, motion.ramp].every((one) => typeof one === 'number') &&
        (motion.clock === undefined || isLoop(motion.clock)) &&
        (motion.flash === undefined || isLoop(motion.flash)));
}
export function packedMotion(motion) {
    if (!motion)
        return null;
    return {
        maps: [motion.maps[0], motion.maps[1], motion.maps[2]],
        atlas: Float32Array.from(motion.atlas),
        colors: Float32Array.from(motion.colors),
        time: motion.time,
        interpolate: motion.interpolate,
        ramp: motion.ramp,
        clock: motion.clock ?? null,
        flash: motion.flash ?? null,
    };
}
export function loopAt({ length, rows }, time) {
    const at = ((time % length) + length) % length;
    let next = 1;
    while (next < rows.length - 1 && rows[next][0] < at)
        next++;
    const [from, to] = [rows[next - 1], rows[next]];
    const along = Math.min(1, Math.max(0, (at - from[0]) / (to[0] - from[0] || 1)));
    return from[1] + (to[1] - from[1]) * along;
}

export const INSTANCE_FLOATS = 8;
const numbers = (value, length) => Array.isArray(value) &&
    (length === undefined || value.length === length) &&
    value.every((item) => Number.isFinite(item));
export function isTraffic(value) {
    if (typeof value !== 'object' || value === null)
        return false;
    const set = value;
    return (typeof set.map === 'string' &&
        Number.isInteger(set.width) &&
        Number.isInteger(set.rows) &&
        numbers(set.track, set.width * set.rows) &&
        numbers(set.instances) &&
        set.instances.length % INSTANCE_FLOATS === 0 &&
        numbers(set.frame, 12) &&
        Number.isFinite(set.unit) &&
        [set.glow1, set.glow2, set.booster, set.sizes, set.path, set.sprite].every((four) => numbers(four, 4)));
}

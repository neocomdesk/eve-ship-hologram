export function sum(values) {
    return values.reduce((total, value) => total + value, 0);
}
export function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

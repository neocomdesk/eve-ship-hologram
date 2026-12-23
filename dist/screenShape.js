export function screenShape(width, height, padding) {
    const short = Math.min(width, height) * (1 - Math.min(Math.max(padding, 0), 0.9));
    return [short / width, short / height];
}

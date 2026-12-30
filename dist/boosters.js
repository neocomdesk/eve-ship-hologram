export const BOOSTER_FLOATS = 14;
export const MAX_BOOSTERS = 48;
export const SPRITE_FLOATS = 8;
export const PACKED_FLOATS = 16;
const isNumbers = (value, length) => Array.isArray(value) &&
    (length === undefined || value.length === length) &&
    value.every((item) => typeof item === 'number');
const isCloseShape = (value) => {
    const shape = value;
    return (isNumbers(shape?.colors, 8) &&
        isNumbers(shape.speeds, 2) &&
        isNumbers(shape.starts, 6) &&
        isNumbers(shape.ends, 6));
};
function readClose(look, noise, cells, boosters) {
    if (typeof look?.gradient !== 'string' ||
        typeof noise !== 'string' ||
        !isNumbers(cells, boosters) ||
        !isNumbers(look.frequencies, 6) ||
        !Array.isArray(look.shapes) ||
        look.shapes.length !== 2 ||
        !look.shapes.every(isCloseShape))
        return null;
    return { look, cells, noise, gradient: look.gradient };
}
export function readBoosters(entry, looks, faction) {
    const hull = entry;
    const all = looks;
    const race = faction === undefined ? undefined : hull?.races?.[faction];
    const look = typeof race === 'string' ? all?.races?.[race] : undefined;
    const items = hull?.items;
    if (!look ||
        typeof all?.sprite !== 'string' ||
        !isNumbers(all.glowNoise) ||
        !isNumbers(all.flameNoise) ||
        !Array.isArray(items) ||
        items.length === 0 ||
        !items.every((item) => isNumbers(item, BOOSTER_FLOATS)))
        return null;
    return {
        items: items,
        look,
        sprite: all.sprite,
        shape: look.shape,
        gradient: look.gradient,
        glowNoise: all.glowNoise,
        flameNoise: all.flameNoise,
        close: readClose(look.close, all.closeNoise, hull?.closeCells, items.length),
        lampScales: isNumbers(hull?.lampScales, items.length) ? hull.lampScales : [],
    };
}
const seed = (i) => {
    const wave = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return wave - Math.floor(wave);
};
const length = (row, from) => Math.hypot(row[from], row[from + 1], row[from + 2]);
const FLARES = [
    { back: 2.5, halo: 0 },
    { back: 3, halo: 1 },
    { back: 3.01, halo: 1 },
];
export function boosterSprites(items, look, size) {
    const sprites = new Float32Array(items.length * FLARES.length * SPRITE_FLOATS);
    items.forEach((row, i) => {
        const scale = Math.max(length(row, 3), length(row, 6));
        const metres = scale * size;
        const reach = length(row, 9) || 1;
        const shorten = metres < 3 ? metres / 3 : 1;
        const phase = seed(i) * 0.7;
        const sizes = [
            [look.glowScale, look.glowScale],
            [look.symHaloScale, look.symHaloScale],
            look.haloScale,
        ];
        FLARES.forEach(({ back, halo }, flare) => {
            const at = (i * FLARES.length + flare) * SPRITE_FLOATS;
            const away = (back * shorten) / size / reach;
            sprites.set([
                row[0] - row[9] * away,
                row[1] - row[10] * away,
                row[2] - row[11] * away,
                scale * sizes[flare][0],
                scale * sizes[flare][1],
                halo + phase,
                halo,
                row[13],
            ], at);
        });
    });
    return sprites;
}
export function boosterLamps({ items, look: { lamp }, lampScales }, size, intensity) {
    if (!lamp || lampScales.length !== items.length)
        return [];
    return items.flatMap((row, i) => {
        const radius = Math.max(length(row, 3), length(row, 6)) * lampScales[i] * lamp.radius * intensity;
        return [
            ...[0, 1, 2].map((axis) => row[axis] - row[9 + axis] * lamp.offset),
            radius,
            ...lamp.color.map((value) => value * radius * size),
        ];
    });
}
export function packBoosters(items, follow = (engine) => engine, closeCells = []) {
    const packed = new Float32Array(items.length * PACKED_FLOATS);
    items.forEach((row, i) => {
        packed.set(row.slice(0, 12), i * PACKED_FLOATS);
        packed[i * PACKED_FLOATS + 12] = row[12];
        packed[i * PACKED_FLOATS + 13] = seed(i + 101);
        packed[i * PACKED_FLOATS + 14] = follow(row[13]);
        packed[i * PACKED_FLOATS + 15] = closeCells[i] ?? 0;
    });
    return packed;
}

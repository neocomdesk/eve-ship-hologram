export const MAX_GLOWS = 16;
export const GLOW_FLOATS = 20;
const ROW_FLOATS = 12;
const [KIND, REPEATS, SCROLL_X, SCROLL_Y, TURN, OFFSET_X, OFFSET_Y, TINT] = [
    12, 13, 14, 15, 16, 17, 18, 19,
];
const isDecal = (item) => item.length === GLOW_FLOATS && item.every((value) => Number.isFinite(value));
const isHue = (tint) => tint !== undefined &&
    tint.length >= 3 &&
    tint.slice(0, 3).every((value) => Number.isFinite(value));
export function packGlows(sets, tints) {
    const packed = [];
    let room = MAX_GLOWS;
    for (const { maps, items } of sets) {
        const [mask, glow] = maps;
        if (maps.length !== 2 || mask === undefined || glow === undefined)
            continue;
        const drawn = items.filter((item) => isDecal(item) && isHue(tints[item[TINT]])).slice(0, room);
        if (drawn.length === 0)
            continue;
        room -= drawn.length;
        const set = {
            maps: [mask, glow],
            count: drawn.length,
            rows: new Float32Array(drawn.length * ROW_FLOATS),
            looks: new Float32Array(drawn.length * 4),
            hues: new Float32Array(drawn.length * 3),
            rates: new Float32Array(drawn.length * 3),
            offsets: new Float32Array(drawn.length * 2),
            moved: new Float32Array(drawn.length * 4),
        };
        drawn.forEach((item, i) => {
            set.rows.set(item.slice(0, ROW_FLOATS), i * ROW_FLOATS);
            set.looks.set([item[KIND], item[REPEATS], Math.sign(item[SCROLL_X]), Math.sign(item[SCROLL_Y])], i * 4);
            set.hues.set(tints[item[TINT]].slice(0, 3), i * 3);
            set.rates.set([item[SCROLL_X], item[SCROLL_Y], item[TURN]], i * 3);
            set.offsets.set([item[OFFSET_X], item[OFFSET_Y]], i * 2);
        });
        moveGlows(set, 0);
        packed.push(set);
    }
    return packed;
}
export const slidPlace = (at, way, moved) => at + way * (moved - at);
const wrapped = (value) => value - Math.floor(value);
export function moveGlows({ count, rates, offsets, moved, }, time) {
    for (let i = 0; i < count; i++) {
        const turn = rates[i * 3 + 2] * time;
        moved[i * 4] = wrapped(rates[i * 3] * time + offsets[i * 2]);
        moved[i * 4 + 1] = wrapped(rates[i * 3 + 1] * time + offsets[i * 2 + 1]);
        moved[i * 4 + 2] = Math.cos(turn);
        moved[i * 4 + 3] = Math.sin(turn);
    }
    return moved;
}

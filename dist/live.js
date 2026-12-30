import { signalAt } from "./signals.js";
const LAYER_RUN = 5;
const FLARE_RUN = 7;
const SOLO = 0;
const HALF = [
    ['color', 3],
    ['fresnel', 3],
    ['alpha', 1],
];
const PLACED = [
    ['transforms', 12],
    ['rests', 6],
];
const FRAME = [
    ['frameNow', 9],
    ['origin', 3],
];
function slotsOf(layer) {
    const spread = (from, fields) => fields.flatMap(([name, count]) => {
        const held = from?.[name];
        return Array.from({ length: count }, (_, i) => held instanceof Float32Array ? [held, i] : [from, name]);
    });
    const { second, motion } = layer;
    return [
        ...spread(layer, HALF),
        ...spread(layer, FRAME),
        ...spread(layer, PLACED),
        ...spread(second, HALF),
        ...spread(second, PLACED),
        ...spread(motion, [['time', 1]]),
    ];
}
const wholeNumbers = (value, run) => Array.isArray(value) &&
    value.length % run === 0 &&
    value.every((part) => typeof part === 'number' && isFinite(part));
function writesTo(target, signal, count, scale, offset) {
    const [into, at] = target ?? [];
    if (!into || at === undefined)
        return [];
    const held = into[at];
    if (held === undefined)
        return [];
    const share = count === SOLO ? 1 : held;
    return [{ into, at, signal, scale: scale * share, offset: offset * share, held }];
}
export function layerWrites(layer, live) {
    if (!wholeNumbers(live, LAYER_RUN))
        return [];
    const slots = slotsOf(layer);
    const writes = [];
    for (let i = 0; i < live.length; i += LAYER_RUN) {
        const [signal, slot, count, scale, offset] = live.slice(i);
        for (let more = 0; more < Math.max(1, count); more++)
            writes.push(...writesTo(slots[slot + more], signal, count, scale, offset));
    }
    return writes;
}
export function flareWrites(flares, row, floats, live) {
    if (!wholeNumbers(live, FLARE_RUN))
        return [];
    const writes = [];
    for (let i = 0; i < live.length; i += FLARE_RUN) {
        const [signal, first, rows, slot, count, scale, offset] = live.slice(i);
        for (let down = 0; down < rows; down++)
            for (let more = 0; more < Math.max(1, count); more++) {
                const at = (row + first + down) * floats + slot + more;
                writes.push(...writesTo([flares, at], signal, count, scale, offset));
            }
    }
    return writes;
}
export function createLive(sets) {
    const known = new Map();
    for (const { signals, writes } of sets)
        for (const write of writes) {
            const key = JSON.stringify(signals[write.signal]);
            let own = known.get(key);
            if (own === undefined) {
                const read = signalAt(signals[write.signal]);
                own = read && { read, writes: [] };
                known.set(key, own);
            }
            own?.writes.push(write);
        }
    const reads = [...known.values()].filter((own) => own !== null);
    let last = 0;
    return {
        count: reads.length,
        apply(time) {
            if (time === last || reads.length === 0)
                return false;
            last = time;
            for (const { read, writes } of reads) {
                const value = time === 0 ? 0 : read(time);
                for (const { into, at, scale, offset, held } of writes)
                    into[at] = time === 0 ? held : offset + scale * value;
            }
            return true;
        },
    };
}

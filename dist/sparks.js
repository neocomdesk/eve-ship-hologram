import { BEAM_PLACES } from "./beamPlaces.js";
import { beamTime, placings } from "./beam.js";
import { isEmitter } from "./emitters.js";
const MAX_SPARKS = 32;
const TINT_FLOATS = 17;
const [MUZZLE, END] = [BEAM_PLACES.indexOf('muzzle'), BEAM_PLACES.indexOf('end')];
const isTimed = (rows, length) => Array.isArray(rows) &&
    rows.length > 0 &&
    rows.every((row) => Array.isArray(row) && row.length === length && row.every(Number.isFinite)) &&
    rows.every((row, i) => i === 0 || row[0] >= rows[i - 1][0]);
function isSpark(value, stretches) {
    if (!isEmitter(value))
        return false;
    const { place, rates, most, inherit, tints } = value;
    return (Array.isArray(place) &&
        Number.isInteger(place[0]) &&
        place[0] >= 0 &&
        place[0] < stretches &&
        [MUZZLE, END].includes(place[1]) &&
        isTimed(rates, 2) &&
        rates.every(([, rate]) => rate >= 0) &&
        (most === undefined || (Number.isInteger(most) && most > 0)) &&
        (inherit === undefined || Number.isFinite(inherit)) &&
        (tints === undefined || isTimed(tints, TINT_FLOATS)));
}
export const readSparks = (value, stretches) => Array.isArray(value)
    ? value.slice(0, MAX_SPARKS).filter((spark) => isSpark(spark, stretches))
    : [];
export const sparksEnd = (sparks, stretch) => Math.max(0, ...sparks
    .filter(({ place }) => place[0] === stretch)
    .map(({ rates }) => {
    const lit = rates.findLastIndex(([, rate]) => rate > 0);
    return lit < 0 ? 0 : rates[Math.min(lit + 1, rates.length - 1)][0];
}));
export function rowAt(rows, time) {
    const next = rows.findIndex(([at]) => at > time);
    if (next === 0)
        return rows[0];
    if (next < 0)
        return rows[rows.length - 1];
    const [from, to] = [rows[next - 1], rows[next]];
    const along = (time - from[0]) / (to[0] - from[0]);
    return from.map((value, i) => value + (to[i] - value) * along);
}
export function emittedIn(rates, from, to) {
    const start = Math.max(from, rates[0][0]);
    if (to <= start)
        return 0;
    const marks = [start, ...rates.map(([at]) => at).filter((at) => at > start && at < to), to];
    return marks.slice(1).reduce((sum, mark, i) => {
        const before = marks[i];
        const middle = rowAt(rates, (before + mark) / 2)[1];
        return sum + middle * (mark - before);
    }, 0);
}
export const SPARK_FLOATS = 16;
const LONGEST_FRAME = 0.3;
export function sparkSource({ rates, life, most = Infinity, }) {
    let carried = 0;
    let ends = [];
    return {
        emit(clock, { axes: [across, , ahead], at, drift }, { now, elapsed }, random) {
            const frame = Math.min(elapsed, LONGEST_FRAME);
            const total = carried + emittedIn(rates, clock - frame, clock);
            carried = total - Math.floor(total);
            ends = ends.filter((end) => end > now);
            const rows = [];
            for (let i = 0; i < Math.floor(total) && ends.length < most; i++) {
                const born = now - frame * random();
                const share = random();
                if (most < Infinity)
                    ends.push(born + life[0] + (life[1] - life[0]) * share);
                rows.push(...at, born, ...across, random(), ...ahead, share, ...drift, 0);
            }
            return rows;
        },
    };
}
export function sparkClock({ weapon: { look }, since, ended, cycle }, time) {
    const { beam, loops } = look;
    if (ended !== null && !(beam && beam.stop))
        return null;
    if (!beam)
        return loops || time >= 0 ? time : null;
    const moment = { since, ended, cycle };
    return beamTime(beam, moment);
}
export function sparkPlace({ weapon: { look }, to }, { from, facing }, end) {
    const tube = look.kind === 'missile' ? from.map((value, i) => value + facing[i]) : to;
    return placings(from, end === MUZZLE ? tube : to, 1).places[end];
}

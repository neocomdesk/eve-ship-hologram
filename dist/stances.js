import { unpackMoves } from "./moves.js";
export const STANCE_KINDS = ['defense', 'propulsion', 'sharpshooter'];
const TURN_FIELDS = 4;
const SHIFT_FIELDS = 3;
export const isStanceKind = (kind) => STANCE_KINDS.includes(kind);
const shiftKey = (from, to) => `${from}>${to}`;
export const STANCE_CLIPS = [
    ...STANCE_KINDS,
    ...STANCE_KINDS.flatMap((from) => STANCE_KINDS.filter((to) => to !== from).map((to) => shiftKey(from, to))),
];
export function unpackStances(entry, moves, vertices, lights, riders) {
    if (!entry || !moves || !Array.isArray(entry.bones) || !Array.isArray(moves.bones))
        return null;
    const parts = entry.bones;
    const count = moves.bones.length;
    const isPart = (part) => Number.isInteger(part) && part >= 1 && part <= count;
    if (parts.length === 0 || !parts.every(isPart) || new Set(parts).size !== parts.length)
        return null;
    const { carries: _carries, ...idle } = moves;
    void _carries;
    const clips = new Map();
    const lengths = new Map();
    for (const clip of STANCE_CLIPS) {
        const rows = entry[clip];
        if (!Array.isArray(rows) || rows.length !== parts.length)
            return null;
        const bones = moves.bones.slice();
        parts.forEach((part, i) => {
            bones[part - 1] = rows[i];
        });
        const posed = unpackMoves({ ...idle, bones }, vertices, lights, riders);
        if (posed === null)
            return null;
        clips.set(clip, posed);
        lengths.set(clip, Math.max(...parts.map((part) => bones[part - 1][3])));
    }
    return { parts, clips, lengths };
}
export function overlayParts(into, from, parts) {
    for (const part of parts) {
        for (let field = 0; field < TURN_FIELDS; field++)
            into.turns[part * TURN_FIELDS + field] = from.turns[part * TURN_FIELDS + field];
        for (let field = 0; field < SHIFT_FIELDS; field++)
            into.shifts[part * SHIFT_FIELDS + field] = from.shifts[part * SHIFT_FIELDS + field];
    }
}
export class StanceDirector {
    length;
    at;
    to = null;
    since = 0;
    next = null;
    constructor(kind, length) {
        this.length = length;
        this.at = kind;
    }
    get kind() {
        return this.next ?? this.to ?? this.at;
    }
    request(kind, seconds, animate) {
        if (!animate) {
            this.at = kind;
            this.to = this.next = null;
            return;
        }
        if (this.to !== null) {
            this.next = kind === this.to ? null : kind;
            return;
        }
        if (kind !== this.at)
            this.start(kind, seconds);
    }
    moving(seconds) {
        this.settle(seconds);
        return this.to !== null;
    }
    frame(seconds) {
        this.settle(seconds);
        if (this.to === null)
            return { clip: this.at, seconds };
        const clip = shiftKey(this.at, this.to);
        return { clip, seconds: Math.max(0, seconds - this.since) };
    }
    start(kind, seconds) {
        this.to = kind;
        this.since = seconds;
    }
    settle(seconds) {
        while (this.to !== null && seconds - this.since >= this.length(shiftKey(this.at, this.to))) {
            const ended = this.since + this.length(shiftKey(this.at, this.to));
            this.at = this.to;
            this.to = null;
            const next = this.next;
            this.next = null;
            if (next !== null && next !== this.at)
                this.start(next, ended);
        }
    }
}

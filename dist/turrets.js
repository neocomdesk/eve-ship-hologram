import { unpackMoves } from "./moves.js";
import { MAX_BONES, MAX_TURRET_BONES } from "./pose.js";
import { isShift, overlayParts, StanceDirector, unpackClips, WARP_CLIPS, } from "./stances.js";
export const TURRET_LOCATOR = "locator_turret_";
export { MAX_TURRET_BONES };
export const INSTANCE_FLOATS = 26;
const MOUNT_ROW = 18;
const SUBSYSTEM = /^(.+)_s(\d+)v\d+$/;
export const isSubsystemOf = (hull, name) => SUBSYSTEM.exec(name)?.[1] === hull;
export function fittedMounts(hull, fitted, entries) {
    const bySlot = new Map();
    for (const name of fitted) {
        const match = SUBSYSTEM.exec(name);
        if (match?.[1] === hull && !bySlot.has(Number(match[2])))
            bySlot.set(Number(match[2]), name);
    }
    const placed = {};
    const offset = [0, 0, 0];
    for (const [, name] of [...bySlot].sort(([a], [b]) => a - b)) {
        const entry = entries.get(name);
        if (!entry)
            continue;
        for (const [prefix, rows] of Object.entries(entry.mounts))
            for (const row of rows)
                (placed[prefix] ??= []).push(isMount(row)
                    ? row.map((value, i) => i >= 14 && i <= 16 ? value + offset[i - 14] : value)
                    : row);
        entry.next?.forEach((value, axis) => (offset[axis] = offset[axis] + value));
    }
    return placed;
}
export const isMount = (row) => Array.isArray(row) &&
    row.length === MOUNT_ROW &&
    row.every((value) => typeof value === "number" && Number.isFinite(value));
function groupOf(mounts, prefix, group) {
    const rows = mounts[prefix];
    return Array.isArray(rows)
        ? rows.filter((row) => isMount(row) && row[0] === group)
        : [];
}
export function mountRows(mounts, locator, slot, nth = slot) {
    if (locator === TURRET_LOCATOR)
        return groupOf(mounts, locator, nth + 1);
    const own = mounts[locator];
    if (Array.isArray(own) && own.some(isMount))
        return groupOf(mounts, locator, nth + 1);
    return groupOf(mounts, TURRET_LOCATOR, slot + 1);
}
export function turretPlacements(slots, index, mounts) {
    const placed = new Map();
    const seen = new Map();
    slots.forEach((typeId, slot) => {
        if (typeId === null || typeId === undefined)
            return;
        const model = index.types[typeId];
        const found = model === undefined ? undefined : index.models[model];
        if (model === undefined || !found || typeof found.locator !== "string")
            return;
        const nth = seen.get(found.locator) ?? 0;
        seen.set(found.locator, nth + 1);
        const rows = mountRows(mounts, found.locator, slot, nth);
        if (rows.length === 0)
            return;
        const { rows: before, slots: taken } = placed.get(model) ?? { rows: [], slots: [] };
        placed.set(model, {
            rows: [...before, ...rows],
            slots: [...taken, ...rows.map(() => slot)],
        });
    });
    return placed;
}
export function determinant(m, at = 0) {
    return (m[at] * (m[at + 5] * m[at + 10] - m[at + 6] * m[at + 9]) -
        m[at + 4] * (m[at + 1] * m[at + 10] - m[at + 2] * m[at + 9]) +
        m[at + 8] * (m[at + 1] * m[at + 6] - m[at + 2] * m[at + 5]));
}
export function normalMatrix(m, out, at = 0) {
    const det = determinant(m) || 1;
    const [ax, ay, az] = [m[0], m[1], m[2]];
    const [bx, by, bz] = [m[4], m[5], m[6]];
    const [cx, cy, cz] = [m[8], m[9], m[10]];
    out.set([
        (by * cz - bz * cy) / det,
        (bz * cx - bx * cz) / det,
        (bx * cy - by * cx) / det,
        (cy * az - cz * ay) / det,
        (cz * ax - cx * az) / det,
        (cx * ay - cy * ax) / det,
        (ay * bz - az * by) / det,
        (az * bx - ax * bz) / det,
        (ax * by - ay * bx) / det,
    ], at);
}
export function packMounts(rows, slots = []) {
    const ordered = rows
        .map((row, i) => ({ row, slot: slots[i] ?? -1, mirrored: determinant(row, 2) < 0 }))
        .sort((a, b) => Number(a.mirrored) - Number(b.mirrored));
    const data = new Float32Array(ordered.length * INSTANCE_FLOATS);
    ordered.forEach(({ row }, i) => {
        const at = i * INSTANCE_FLOATS;
        const matrix = row.slice(2);
        data.set(matrix, at);
        normalMatrix(matrix, data, at + 16);
        const bone = row[1];
        data[at + 25] =
            Number.isInteger(bone) && bone > 0 && bone <= MAX_BONES ? bone : 0;
    });
    return {
        data,
        count: ordered.length,
        mirrored: ordered.filter(({ mirrored }) => mirrored).length,
        slots: ordered.map(({ slot }) => slot),
    };
}
export function turretPoser(entry, vertices, kind) {
    const { moves, warp } = (entry ?? {});
    if (!moves ||
        !Array.isArray(moves.bones) ||
        moves.bones.length > MAX_TURRET_BONES)
        return null;
    const idle = unpackMoves(moves, vertices, 0);
    if (!idle)
        return null;
    const clips = warp
        ? unpackClips(warp, WARP_CLIPS, moves, vertices, 0, {
            cones: 0,
            engines: 0,
        })
        : null;
    const director = clips
        ? new StanceDirector(kind, (clip) => clips.lengths.get(clip) ?? 0)
        : null;
    return {
        bones: idle.bones,
        turns: idle.turns,
        shifts: idle.shifts,
        request(to, animate, starts, now) {
            director?.request(to, starts, animate, now);
        },
        moving: (seconds) => director?.moving(seconds) ?? false,
        pose(now, loop) {
            idle.pose(loop);
            if (!clips || !director)
                return;
            const frame = director.frame(now);
            const clip = clips.clips.get(frame.clip);
            if (!clip)
                return;
            clip.pose(isShift(frame.clip) ? frame.seconds : loop);
            overlayParts(idle, clip, clips.parts, clips.riders);
        },
    };
}

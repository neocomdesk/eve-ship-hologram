import { unpackMoves } from "./moves.js";
import { MAX_BONES, MAX_TURRET_BONES } from "./pose.js";
import { isShift, overlayParts, StanceDirector, unpackClips, WARP_CLIPS, } from "./stances.js";
export const TURRET_LOCATOR = 'locator_turret_';
export { MAX_TURRET_BONES };
export const INSTANCE_FLOATS = 26;
const MOUNT_ROW = 18;
export const isMount = (row) => Array.isArray(row) &&
    row.length === MOUNT_ROW &&
    row.every((value) => typeof value === 'number' && Number.isFinite(value));
function groupOf(mounts, prefix, group) {
    const rows = mounts[prefix];
    return Array.isArray(rows) ? rows.filter((row) => isMount(row) && row[0] === group) : [];
}
export function mountRows(mounts, locator, slot) {
    const group = slot + 1;
    const own = locator === TURRET_LOCATOR ? [] : groupOf(mounts, locator, group);
    return own.length > 0 ? own : groupOf(mounts, TURRET_LOCATOR, group);
}
export function turretPlacements(slots, index, mounts) {
    const placed = new Map();
    slots.forEach((typeId, slot) => {
        if (typeId === null || typeId === undefined)
            return;
        const model = index.types[typeId];
        const found = model === undefined ? undefined : index.models[model];
        if (model === undefined || !found || typeof found.locator !== 'string')
            return;
        const rows = mountRows(mounts, found.locator, slot);
        if (rows.length > 0)
            placed.set(model, [...(placed.get(model) ?? []), ...rows]);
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
export function packMounts(rows) {
    const ordered = rows
        .map((row) => ({ row, mirrored: determinant(row, 2) < 0 }))
        .sort((a, b) => Number(a.mirrored) - Number(b.mirrored));
    const data = new Float32Array(ordered.length * INSTANCE_FLOATS);
    ordered.forEach(({ row }, i) => {
        const at = i * INSTANCE_FLOATS;
        const matrix = row.slice(2);
        data.set(matrix, at);
        normalMatrix(matrix, data, at + 16);
        const bone = row[1];
        data[at + 25] = Number.isInteger(bone) && bone > 0 && bone <= MAX_BONES ? bone : 0;
    });
    return {
        data,
        count: ordered.length,
        mirrored: ordered.filter(({ mirrored }) => mirrored).length,
    };
}
export function turretPoser(entry, vertices, kind) {
    const { moves, warp } = (entry ?? {});
    if (!moves || !Array.isArray(moves.bones) || moves.bones.length > MAX_TURRET_BONES)
        return null;
    const idle = unpackMoves(moves, vertices, 0);
    if (!idle)
        return null;
    const clips = warp
        ? unpackClips(warp, WARP_CLIPS, moves, vertices, 0, { cones: 0, engines: 0 })
        : null;
    const director = clips
        ? new StanceDirector(kind, (clip) => clips.lengths.get(clip) ?? 0)
        : null;
    return {
        bones: idle.bones,
        turns: idle.turns,
        shifts: idle.shifts,
        request(to, animate, seconds) {
            director?.request(to, seconds, animate);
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

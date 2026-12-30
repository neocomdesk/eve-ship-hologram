import { bears, createGunRig } from "./gunRig.js";
import { loopEnds, lookSeconds, playedLook } from "./weapon.js";
const TRACK_SECONDS = 1;
const RANDOM_DELAY = 0.6;
const RECHECK_SECONDS = 2;
const LEAST_CYCLE = 0.5;
const turned = ({ turns, shifts }, part, [x, y, z]) => {
    const [a, b, c, d] = [
        turns[part * 4],
        turns[part * 4 + 1],
        turns[part * 4 + 2],
        turns[part * 4 + 3],
    ];
    const cx = b * z - c * y + d * x;
    const cy = c * x - a * z + d * y;
    const cz = a * y - b * x + d * z;
    return [
        x + 2 * (b * cz - c * cy) + shifts[part * 3],
        y + 2 * (c * cx - a * cz) + shifts[part * 3 + 1],
        z + 2 * (a * cy - b * cx) + shifts[part * 3 + 2],
    ];
};
export function placedMount({ matrix: m, part }, hull) {
    const place = (x, y, z) => {
        const point = [
            m[0] * x + m[4] * y + m[8] * z + m[12],
            m[1] * x + m[5] * y + m[9] * z + m[13],
            m[2] * x + m[6] * y + m[10] * z + m[14],
        ];
        return part > 0 && hull ? turned(hull, part, point) : point;
    };
    const origin = place(0, 0, 0);
    const axes = [place(1, 0, 0), place(0, 1, 0), place(0, 0, 1)].map((end) => end.map((value, i) => value - origin[i]));
    return {
        place: (point) => place(...point),
        turn: (way) => place(...way).map((value, i) => value - origin[i]),
        up: axes[1],
        aim(target) {
            const away = target.map((value, i) => value - origin[i]);
            return axes.map((axis) => {
                const square = axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2 || 1;
                return (axis[0] * away[0] + axis[1] * away[1] + axis[2] * away[2]) / square;
            });
        },
    };
}
export function createBattery(sets, { random = Math.random, clear = () => true } = {}) {
    const manned = (set) => ({
        set,
        barrels: set.mounts.map((mount) => ({ rig: createGunRig(set.weapon), mount })),
        influence: 0,
        next: 0,
        position: 0,
        firing: null,
        look: playedLook(set.weapon.look),
        lasts: lookSeconds(set.weapon.look),
        ends: loopEnds(set.weapon.look),
    });
    const guns = sets.map(manned);
    let wanted = new Set();
    let speeds = {};
    let held = false;
    let still = true;
    let clock = 0;
    const isWanted = ({ set }) => !held && wanted.has(set.slot);
    const muzzlesOf = ({ set: { weapon } }, position) => {
        const [positions, step] = weapon.cycle;
        const { length } = weapon.look.stretches;
        return positions > 1
            ? Array.from({ length: step }, (_, i) => position + i).filter((i) => i < length)
            : Array.from({ length }, (_, i) => i);
    };
    const best = (gun, hull, target, later) => {
        const { weapon } = gun.set;
        const homes = weapon.look.kind === 'missile';
        const ranked = gun.barrels
            .map(({ mount, rig }, barrel) => {
            const placed = placedMount(mount, hull);
            const [ux, uy, uz] = placed.up;
            const away = target.map((value, i) => value - placed.place([0, 0, 0])[i]);
            const facing = (ux * away[0] + uy * away[1] + uz * away[2]) /
                (Math.hypot(ux, uy, uz) * Math.hypot(...away) || 1);
            return { barrel, rig, placed, facing };
        })
            .filter(({ placed }) => homes || bears(weapon, placed.aim(target)))
            .sort((a, b) => b.facing - a.facing);
        if (homes)
            return ranked[0]?.barrel;
        return ranked.find(({ rig, placed }) => {
            const muzzle = placed.place(rig.muzzle(muzzlesOf(gun, gun.position)[0] ?? 0));
            return clear(muzzle, target) && clear(muzzle, later);
        })?.barrel;
    };
    const clipOf = (gun, position) => {
        const { fires } = gun.set.weapon.rig;
        const step = Math.floor(position / gun.set.weapon.cycle[1]);
        return fires[step % fires.length];
    };
    const stop = (gun) => {
        gun.firing = null;
    };
    const fire = (gun, hull, target, later) => {
        const { weapon, cycle } = gun.set;
        const barrel = best(gun, hull, target, later);
        if (barrel === undefined) {
            gun.next = clock + LEAST_CYCLE;
            return;
        }
        gun.firing = {
            barrel,
            since: clock,
            speed: speeds[gun.set.slot],
            ended: null,
            checked: clock,
            position: gun.position,
            rolls: weapon.look.stretches.map(() => random()),
        };
        const [positions, step] = weapon.cycle;
        const muzzles = weapon.look.stretches.length;
        if (positions > 1)
            gun.position = gun.position + step < Math.min(positions * step, muzzles) ? gun.position + step : 0;
        gun.next = clock + Math.max(LEAST_CYCLE, cycle);
    };
    const advanceGun = (gun, elapsed, hull, aimAt) => {
        const { weapon } = gun.set;
        const on = isWanted(gun);
        if (on && gun.influence === 0 && !gun.firing)
            gun.next = clock + weapon.tracking + (weapon.random ? random() * RANDOM_DELAY : 0);
        const change = still ? 1 : elapsed / TRACK_SECONDS;
        const tracks = on || (gun.firing !== null && !held);
        gun.influence = Math.min(1, Math.max(0, gun.influence + (tracks ? change : -change)));
        const { firing } = gun;
        if (firing) {
            const since = clock - firing.since;
            const { loops } = weapon.look;
            const end = () => (firing.ended ??= Math.max(clock, firing.since + gun.ends.opens));
            if (loops && !on)
                end();
            if (loops && firing.ended === null && clock - firing.checked >= RECHECK_SECONDS) {
                const barrel = best(gun, hull, aimAt(0), aimAt(RECHECK_SECONDS));
                if (barrel === undefined)
                    end();
                else
                    Object.assign(firing, { barrel, checked: clock });
            }
            const over = loops
                ? firing.ended !== null && clock >= firing.ended + gun.ends.closes
                : since > Math.max(gun.lasts, clipOf(gun, firing.position).duration);
            if (over || still || held)
                stop(gun);
        }
        const ready = on && !still && clock >= gun.next && gun.influence === 1;
        if (ready && !(gun.firing && weapon.look.loops))
            fire(gun, hull, aimAt(0), aimAt(Math.min(RECHECK_SECONDS, gun.lasts)));
    };
    const poseGun = (gun, hull, target, loop) => {
        const { active } = gun.set.weapon.rig;
        gun.barrels.forEach(({ rig, mount }, i) => {
            const { firing } = gun;
            const clip = firing?.barrel === i ? clipOf(gun, firing.position) : active;
            const since = firing ? clock - firing.since : 0;
            const plays = clip !== active && since < clip.duration;
            rig.pose(placedMount(mount, hull).aim(target), gun.influence, plays ? clip : active, plays ? since : loop % active.duration);
        });
    };
    const shotsOf = (gun, hull, target) => {
        const { firing } = gun;
        if (!firing)
            return [];
        const { weapon } = gun.set;
        const since = clock - firing.since;
        if (!weapon.look.loops && since > gun.lasts)
            return [];
        const { rig, mount } = gun.barrels[firing.barrel];
        const { place, turn } = placedMount(mount, hull);
        const played = gun.look(since);
        return [
            {
                firing,
                weapon,
                speed: firing.speed,
                to: target,
                since,
                ended: firing.ended !== null && clock >= firing.ended ? clock - firing.ended : null,
                cycle: gun.set.cycle,
                stretches: muzzlesOf(gun, firing.position).flatMap((i) => {
                    const stretch = played[i];
                    return stretch
                        ? [
                            {
                                ...stretch,
                                from: place(rig.muzzle(i)),
                                facing: turn(rig.facing(i)),
                                roll: firing.rolls[i],
                                quads: weapon.look.stretches[i].quads,
                                stretch: i,
                            },
                        ]
                        : [];
                }),
            },
        ];
    };
    return {
        add(set) {
            const gun = manned(set);
            guns.push(gun);
            return gun.barrels.map(({ rig }) => rig);
        },
        want(slots, flown = {}) {
            wanted = slots;
            speeds = flown;
        },
        hold(on) {
            held = on;
        },
        stow() {
            for (const gun of guns) {
                gun.influence = 0;
                stop(gun);
            }
        },
        get busy() {
            return guns.some((gun) => gun.influence > 0 || gun.firing !== null || isWanted(gun));
        },
        advance(elapsed, moving, hull, aimAt, loop = 0) {
            still = !moving;
            if (moving)
                clock += elapsed;
            const target = aimAt(0);
            return guns.flatMap((gun) => {
                advanceGun(gun, elapsed, hull, aimAt);
                poseGun(gun, hull, target, loop);
                return shotsOf(gun, hull, target);
            });
        },
    };
}

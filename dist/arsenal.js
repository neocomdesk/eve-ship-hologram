import { createBeamLayer } from "./beamLayer.js";
import { createBattery } from "./battery.js";
import { lineOfFire } from "./lineOfFire.js";
import { createMissileLayer } from "./missileLayer.js";
import { createShipBeams } from "./shipBeams.js";
import { createSparkLayer } from "./sparkLayer.js";
import { createStretchLayer } from "./stretchLayer.js";
import { targetAt } from "./target.js";
import { INSTANCE_FLOATS } from "./turrets.js";
import { gunVertices } from "./weapon.js";
const PART = INSTANCE_FLOATS - 1;
const mountsOf = ({ mounts: { data, count } }) => Array.from({ length: count }, (_, i) => {
    const row = data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS);
    return { matrix: row.subarray(0, 16), part: row[PART] };
});
const beamShots = (shots) => shots.flatMap(({ weapon: { look }, stretches, to, since, ended, cycle }) => look.beam
    ? [{ beam: look.beam, from: stretches.map(({ from }) => from), to, since, ended, cycle, strength: 1 }]
    : []);
export function createArsenal(gl, hull, layer, batch) {
    const clearOf = lineOfFire(hull);
    let posed = null;
    const clear = (from, to) => clearOf(from, to, posed);
    const manned = () => createBattery([], { clear });
    let battery = manned();
    let placed = [];
    let rigs = new Map();
    let slots = new Set();
    let speeds;
    let shots = [];
    let stretches = null;
    const beams = createBeamLayer(batch, hull);
    const missiles = createMissileLayer(gl, hull);
    const sparks = createSparkLayer(gl, hull);
    const running = createShipBeams(hull);
    let held = false;
    let reaching = [];
    return {
        place(next) {
            placed = next;
            battery = manned();
            battery.want(slots, speeds);
            rigs = new Map();
            shots = [];
            layer.aim(null);
        },
        arm(turret, arms) {
            const own = placed.find((candidate) => candidate.turret === turret);
            const vertices = gunVertices(arms.weapon.rig, turret.mesh.vertices);
            if (!own || !vertices || rigs.has(turret))
                return;
            stretches ??= createStretchLayer(gl, hull);
            stretches.load(arms);
            if (arms.weapon.look.beam && arms.draws)
                beams.load(arms.weapon.look.beam, arms.draws);
            missiles.load(arms);
            sparks.load(arms);
            layer.arm(turret, vertices);
            const mounts = mountsOf(own);
            const taken = [];
            for (const slot of new Set(own.mounts.slots)) {
                const held = mounts.flatMap((_, i) => (own.mounts.slots[i] === slot ? [i] : []));
                const made = battery.add({
                    slot,
                    weapon: arms.weapon,
                    cycle: own.cycles?.[held[0]] ?? 0,
                    mounts: held.map((i) => mounts[i]),
                });
                held.forEach((i, at) => (taken[i] = made[at]));
            }
            rigs.set(turret, taken);
        },
        want(next, flown) {
            slots = next;
            speeds = flown;
            battery.want(next, flown);
        },
        run(modules, moving) {
            running.run(modules, moving);
            for (const { beam, draws } of running.looks)
                beams.load(beam, draws);
        },
        hold(on) {
            held = on;
            battery.hold(on);
        },
        stow() {
            held = true;
            reaching = [];
            battery.hold(true);
            battery.stow();
            shots = [];
            layer.aim(null);
        },
        recall() {
            missiles.clear();
            sparks.clear();
        },
        setSun: (towards) => missiles.setSun(towards),
        get aiming() {
            return battery.busy || missiles.busy || sparks.busy;
        },
        get busy() {
            return battery.busy || missiles.busy || sparks.busy || running.busy;
        },
        advance(elapsed, moving, pose, loop, seconds) {
            posed = pose;
            const hullPose = pose;
            shots = battery.advance(elapsed, moving, hullPose, (after) => targetAt(seconds + after, hull.radius, hull.centre), loop);
            const target = targetAt(seconds, hull.radius, hull.centre);
            missiles.advance(elapsed, moving, shots, target);
            sparks.advance(elapsed, moving, shots);
            running.advance(elapsed, moving);
            reaching = held ? [] : running.shots(target);
            layer.aim(battery.busy ? rigs : null);
        },
        draw(select, eye, time, fill) {
            missiles.draw(select, fill);
            stretches?.draw(select, shots, fill);
            beams.draw(select, [...beamShots(shots), ...reaching], eye, time, fill);
            sparks.draw(select, fill);
        },
        glows() {
            return shots.flatMap(({ weapon, stretches: fired }) => fired.flatMap(({ from, light, stretch, time }) => {
                const lamp = weapon.look.stretches[stretch].light;
                if (!light || !lamp || time < 0)
                    return [];
                const [amplitude = 0] = lamp.noise;
                const level = light.brightness * lamp.radius * (amplitude ? amplitude / 2 : 1);
                return level > 0
                    ? [
                        {
                            spot: [
                                ...from.map((value, axis) => (value - hull.centre[axis]) / hull.size),
                                lamp.radius / hull.size,
                            ],
                            hue: light.color.map((value) => value * level),
                            inner: lamp.inner ?? 0,
                        },
                    ]
                    : [];
            }));
        },
    };
}

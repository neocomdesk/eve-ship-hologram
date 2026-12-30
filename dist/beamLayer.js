import { beamTime, loadedBeam, placings, poseBeam, reachOf } from "./beam.js";
export function createBeamLayer(batch, { centre, size }) {
    const batches = new Map();
    const placed = (point) => point.map((value, axis) => (value - centre[axis]) / size);
    return {
        load({ weapon, draws }) {
            const { beam } = weapon.look;
            if (!beam || !draws || batches.has(weapon))
                return;
            const made = batch();
            made.set([loadedBeam(beam, draws, 1 / size)]);
            batches.set(weapon, made);
        },
        draw(select, shots, eye, time, fill) {
            if (fill <= 0)
                return;
            for (const shot of shots) {
                const { beam } = shot.weapon.look;
                const own = batches.get(shot.weapon);
                const [first] = shot.stretches;
                if (!beam || !own || !first)
                    continue;
                const to = placed(shot.to);
                const made = shot.stretches.map(({ from }) => placings(placed(from), to, 1 / size));
                const away = Math.hypot(...placed(first.from).map((value, i) => value - eye[i])) * size;
                const reach = reachOf(away, made[0].length * size);
                own.pose((layers, flares) => poseBeam(beam, layers, flares, beamTime(beam, shot), reach, 1 / size, made.map(({ places }) => places)));
                for (const under of [true, false])
                    own.draw(select, time, fill, 0, under);
            }
        },
    };
}

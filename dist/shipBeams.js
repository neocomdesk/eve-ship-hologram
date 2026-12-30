import { createRuns } from "./moduleRuns.js";
const STRIDE = 8;
const LEAST_SIZE = 10;
export function halfSizes(vertexData) {
    const sizes = [0, 0, 0];
    for (let i = 0; i < vertexData.length; i += STRIDE)
        for (let axis = 0; axis < 3; axis++)
            sizes[axis] = Math.max(sizes[axis], Math.abs(vertexData[i + axis]));
    return sizes;
}
export function edgeToward(sizes, bounds, target) {
    const length = Math.hypot(...target) || 1;
    const radii = sizes.map((size) => size * bounds);
    if (radii.some((radius) => radius <= LEAST_SIZE))
        return [0, 0, 0];
    const across = Math.hypot(...target.map((value, axis) => value / length / radii[axis]));
    return target.map((value) => value / length / across);
}
export function pulseTime({ beam: { start }, paced }, { since, cycle }) {
    const length = start[1] - start[0];
    return paced ? ((since % cycle) / cycle) * length : since % length;
}
export function createShipBeams({ vertexData }) {
    const shown = new Map();
    let sizes = null;
    let still = true;
    return {
        run(modules, moving) {
            const beamed = modules.flatMap(({ id, cycle, look }) => look?.kind === 'beam' ? [{ id, cycle, look }] : []);
            for (const { look } of beamed)
                if (!shown.has(look))
                    shown.set(look, createRuns());
            for (const [look, runs] of shown)
                runs.want(beamed.filter((module) => module.look === look), moving);
        },
        get looks() {
            return [...shown.keys()];
        },
        get busy() {
            return [...shown.values()].some((runs) => runs.busy);
        },
        advance(elapsed, moving) {
            still = !moving;
            for (const runs of shown.values())
                runs.advance(elapsed, moving);
        },
        shots(target) {
            if (still)
                return [];
            return [...shown].flatMap(([look, runs]) => runs.moments().map((moment) => ({
                beam: look.beam,
                to: target,
                from: [edgeToward((sizes ??= halfSizes(vertexData)), look.bounds, target)],
                since: pulseTime(look, moment),
                ended: null,
                cycle: 0,
                strength: moment.strength,
            })));
        },
    };
}

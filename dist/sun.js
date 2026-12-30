import { clamp } from "./math.js";
const FITTING_SUN = [0.539, 0.539, 0.647];
const DEGREE = Math.PI / 180;
export const DEFAULT_SUN = (() => {
    const [x, y, z] = FITTING_SUN;
    return {
        direction: 360 + Math.atan2(-x, z) / DEGREE,
        height: Math.atan2(y, Math.hypot(x, z)) / DEGREE,
    };
})();
const known = (value, otherwise) => (Number.isFinite(value) ? value : otherwise);
export function sunAxes(sun) {
    const { direction, height } = sun ?? DEFAULT_SUN;
    const bearing = known(direction, DEFAULT_SUN.direction) * DEGREE;
    const raised = clamp(known(height, DEFAULT_SUN.height), -90, 90) * DEGREE;
    const [across, ahead] = [-Math.sin(bearing), Math.cos(bearing)];
    const [level, above] = [Math.cos(raised), Math.sin(raised)];
    return {
        towards: [across * level, above, ahead * level],
        right: [ahead, 0, -across],
        up: [-across * above, level, -ahead * above],
    };
}

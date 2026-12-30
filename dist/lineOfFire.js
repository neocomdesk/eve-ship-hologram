const STRIDE = 8;
const LEAST_REACH = 0.5;
const CLUSTER = 64 * 3;
const BALL = 4;
function ballsOf({ vertexData, indices }) {
    const balls = new Float32Array(Math.ceil(indices.length / CLUSTER) * BALL);
    for (let ball = 0; ball < balls.length; ball += BALL) {
        const first = (ball / BALL) * CLUSTER;
        const last = Math.min(indices.length, first + CLUSTER);
        let reach = 0;
        for (let axis = 0; axis < 3; axis++) {
            let least = Infinity;
            let most = -Infinity;
            for (let i = first; i < last; i++) {
                const value = vertexData[indices[i] * STRIDE + axis];
                if (value < least)
                    least = value;
                if (value > most)
                    most = value;
            }
            balls[ball + axis] = (least + most) / 2;
            reach += ((most - least) / 2) ** 2;
        }
        balls[ball + 3] = reach;
    }
    return balls;
}
export function lineOfFire(solid) {
    const { indices } = solid;
    let balls = new Float32Array(0);
    let measured = null;
    return function clear(from, to) {
        const { vertexData } = solid;
        if (measured !== vertexData) {
            balls = ballsOf(solid);
            measured = vertexData;
        }
        const ox = from[0];
        const oy = from[1];
        const oz = from[2];
        let dx = to[0] - ox;
        let dy = to[1] - oy;
        let dz = to[2] - oz;
        const length = Math.hypot(dx, dy, dz) || 1;
        dx /= length;
        dy /= length;
        dz /= length;
        for (let ball = 0; ball < balls.length; ball += BALL) {
            const bx = balls[ball] - ox;
            const by = balls[ball + 1] - oy;
            const bz = balls[ball + 2] - oz;
            const along = bx * dx + by * dy + bz * dz;
            const square = balls[ball + 3];
            const apart = bx * bx + by * by + bz * bz;
            if (apart - along * along > square || (along < 0 && apart > square))
                continue;
            const first = (ball / BALL) * CLUSTER;
            const last = Math.min(indices.length, first + CLUSTER);
            for (let i = first; i < last; i += 3) {
                const a = indices[i] * STRIDE;
                const b = indices[i + 1] * STRIDE;
                const c = indices[i + 2] * STRIDE;
                const ax = vertexData[a];
                const ay = vertexData[a + 1];
                const az = vertexData[a + 2];
                const ux = vertexData[b] - ax;
                const uy = vertexData[b + 1] - ay;
                const uz = vertexData[b + 2] - az;
                const vx = vertexData[c] - ax;
                const vy = vertexData[c + 1] - ay;
                const vz = vertexData[c + 2] - az;
                const px = dy * vz - dz * vy;
                const py = dz * vx - dx * vz;
                const pz = dx * vy - dy * vx;
                const area = ux * px + uy * py + uz * pz;
                if (area === 0)
                    continue;
                const tx = ox - ax;
                const ty = oy - ay;
                const tz = oz - az;
                const u = (tx * px + ty * py + tz * pz) / area;
                if (u < 0 || u > 1)
                    continue;
                const qx = ty * uz - tz * uy;
                const qy = tz * ux - tx * uz;
                const qz = tx * uy - ty * ux;
                const v = (dx * qx + dy * qy + dz * qz) / area;
                if (v < 0 || u + v > 1)
                    continue;
                const reach = (vx * qx + vy * qy + vz * qz) / area;
                if (reach > LEAST_REACH && reach < length)
                    return false;
            }
        }
        return true;
    };
}

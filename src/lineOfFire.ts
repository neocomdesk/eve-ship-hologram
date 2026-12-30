import type { Posed } from './pose.ts';

export interface Solid {
  vertexData: Float32Array;
  indices: Uint32Array;
}

const STRIDE = 8;
const LEAST_REACH = 0.5;
const CLUSTER = 64 * 3;
const BALL = 4;

export type FiringPose = Pick<Posed, 'bones' | 'turns' | 'shifts'>;

interface Cluster {
  bone: number;
  first: number;
  last: number;
}

function clustersOf(indices: Uint32Array, bones: Uint8Array | null): Cluster[] {
  const clusters: Cluster[] = [];
  let open: Cluster | null = null;
  for (let i = 0; i < indices.length; i += 3) {
    const bone = bones?.[indices[i]!] ?? 0;
    if (!open || open.bone !== bone || i - open.first >= CLUSTER)
      clusters.push((open = { bone, first: i, last: i }));
    open.last = i + 3;
  }
  return clusters;
}

function ballsOf({ vertexData, indices }: Solid, clusters: Cluster[]): Float32Array {
  const balls = new Float32Array(clusters.length * BALL);
  clusters.forEach(({ first, last }, n) => {
    const ball = n * BALL;
    let reach = 0;
    for (let axis = 0; axis < 3; axis++) {
      let least = Infinity;
      let most = -Infinity;
      for (let i = first; i < last; i++) {
        const value = vertexData[indices[i]! * STRIDE + axis]!;
        if (value < least) least = value;
        if (value > most) most = value;
      }
      balls[ball + axis] = (least + most) / 2;
      reach += ((most - least) / 2) ** 2;
    }
    balls[ball + 3] = reach;
  });
  return balls;
}

function beforeBone({ turns, shifts }: FiringPose, bone: number, point: ArrayLike<number>) {
  const x = -turns[bone * 4]!;
  const y = -turns[bone * 4 + 1]!;
  const z = -turns[bone * 4 + 2]!;
  const w = turns[bone * 4 + 3]!;
  const px = point[0]! - shifts[bone * 3]!;
  const py = point[1]! - shifts[bone * 3 + 1]!;
  const pz = point[2]! - shifts[bone * 3 + 2]!;
  const cx = y * pz - z * py + w * px;
  const cy = z * px - x * pz + w * py;
  const cz = x * py - y * px + w * pz;
  return [px + 2 * (y * cz - z * cy), py + 2 * (z * cx - x * cz), pz + 2 * (x * cy - y * cx)];
}

function rayOf(from: ArrayLike<number>, to: ArrayLike<number>) {
  const [dx, dy, dz] = [to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!];
  const length = Math.hypot(dx, dy, dz) || 1;
  return [from[0]!, from[1]!, from[2]!, dx / length, dy / length, dz / length, length];
}

export function lineOfFire({ vertexData, indices }: Solid) {
  let clusters: Cluster[] = [];
  let balls: Float32Array = new Float32Array(0);
  let grouped: Uint8Array | null | undefined;
  return function clear(
    from: ArrayLike<number>,
    to: ArrayLike<number>,
    pose: FiringPose | null = null
  ): boolean {
    const bones = pose?.bones ?? null;
    if (grouped !== bones) {
      clusters = clustersOf(indices, bones);
      balls = ballsOf({ vertexData, indices }, clusters);
      grouped = bones;
    }
    const rays: number[][] = [rayOf(from, to)];
    for (let n = 0; n < clusters.length; n++) {
      const { bone, first, last } = clusters[n]!;
      const [ox, oy, oz, dx, dy, dz, length] = (rays[bone] ??= rayOf(
        beforeBone(pose!, bone, from),
        beforeBone(pose!, bone, to)
      )) as [number, number, number, number, number, number, number];
      const ball = n * BALL;
      const bx = balls[ball]! - ox;
      const by = balls[ball + 1]! - oy;
      const bz = balls[ball + 2]! - oz;
      const along = bx * dx + by * dy + bz * dz;
      const square = balls[ball + 3]!;
      const apart = bx * bx + by * by + bz * bz;
      if (apart - along * along > square || (along < 0 && apart > square)) continue;
      for (let i = first; i < last; i += 3) {
        const a = indices[i]! * STRIDE;
        const b = indices[i + 1]! * STRIDE;
        const c = indices[i + 2]! * STRIDE;
        const ax = vertexData[a]!;
        const ay = vertexData[a + 1]!;
        const az = vertexData[a + 2]!;
        const ux = vertexData[b]! - ax;
        const uy = vertexData[b + 1]! - ay;
        const uz = vertexData[b + 2]! - az;
        const vx = vertexData[c]! - ax;
        const vy = vertexData[c + 1]! - ay;
        const vz = vertexData[c + 2]! - az;
        const px = dy * vz - dz * vy;
        const py = dz * vx - dx * vz;
        const pz = dx * vy - dy * vx;
        const area = ux * px + uy * py + uz * pz;
        if (area === 0) continue;
        const tx = ox - ax;
        const ty = oy - ay;
        const tz = oz - az;
        const u = (tx * px + ty * py + tz * pz) / area;
        if (u < 0 || u > 1) continue;
        const qx = ty * uz - tz * uy;
        const qy = tz * ux - tx * uz;
        const qz = tx * uy - ty * ux;
        const v = (dx * qx + dy * qy + dz * qz) / area;
        if (v < 0 || u + v > 1) continue;
        const reach = (vx * qx + vy * qy + vz * qz) / area;
        if (reach > LEAST_REACH && reach < length) return false;
      }
    }
    return true;
  };
}

import type { Posed } from './pose.js';
export interface Solid {
    vertexData: Float32Array;
    indices: Uint32Array;
}
export type FiringPose = Pick<Posed, 'bones' | 'turns' | 'shifts'>;
export declare function lineOfFire({ vertexData, indices }: Solid): (from: ArrayLike<number>, to: ArrayLike<number>, pose?: FiringPose | null) => boolean;

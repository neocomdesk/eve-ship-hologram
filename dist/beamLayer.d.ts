import type { Vec } from './battery.js';
import { type Beam, type BeamMoment } from './beam.js';
import type { EffectBatch } from './effectLayer.js';
import type { EffectDraws } from './effects.js';
import type { Program } from './gl.js';
export interface BeamShot extends BeamMoment {
    beam: Beam;
    to: Vec;
    from: Vec[];
    strength: number;
}
export declare function createBeamLayer(batch: () => EffectBatch, { centre, size }: {
    centre: ArrayLike<number>;
    size: number;
}): {
    load(beam: Beam, draws: EffectDraws<ImageBitmap>): void;
    draw(select: (program: Program) => void, shots: readonly BeamShot[], eye: ArrayLike<number>, time: number, fill: number): void;
};

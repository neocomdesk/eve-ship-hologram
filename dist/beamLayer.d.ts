import type { Shot } from './battery.js';
import type { EffectBatch } from './effectLayer.js';
import type { Program } from './gl.js';
import type { Arms } from './modules.js';
export declare function createBeamLayer(batch: () => EffectBatch, { centre, size }: {
    centre: ArrayLike<number>;
    size: number;
}): {
    load({ weapon, draws }: Arms): void;
    draw(select: (program: Program) => void, shots: readonly Shot[], eye: ArrayLike<number>, time: number, fill: number): void;
};

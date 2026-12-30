import type { Vec } from './battery.ts';
import {
  beamTime,
  loadedBeam,
  placings,
  poseBeam,
  reachOf,
  type Beam,
  type BeamMoment,
} from './beam.ts';
import type { EffectBatch } from './effectLayer.ts';
import type { EffectDraws } from './effects.ts';
import type { Program } from './gl.ts';

export interface BeamShot extends BeamMoment {
  beam: Beam;
  to: Vec;
  from: Vec[];
  strength: number;
}

export function createBeamLayer(
  batch: () => EffectBatch,
  { centre, size }: { centre: ArrayLike<number>; size: number }
) {
  const batches = new Map<Beam, EffectBatch>();
  const placed = (point: Vec) => point.map((value, axis) => (value - centre[axis]!) / size) as Vec;
  return {
    load(beam: Beam, draws: EffectDraws<ImageBitmap>) {
      if (batches.has(beam)) return;
      const made = batch();
      made.set([loadedBeam(beam, draws, 1 / size)]);
      batches.set(beam, made);
    },
    draw(
      select: (program: Program) => void,
      shots: readonly BeamShot[],
      eye: ArrayLike<number>,
      time: number,
      fill: number
    ) {
      if (fill <= 0) return;
      for (const shot of shots) {
        const { beam, from, strength } = shot;
        const own = batches.get(beam);
        const [first] = from;
        if (!own || !first) continue;
        const to = placed(shot.to);
        const made = from.map((point) => placings(placed(point), to, 1 / size));
        const away = Math.hypot(...placed(first).map((value, i) => value - eye[i]!)) * size;
        const reach = reachOf(away, made[0]!.length * size);
        own.pose((layers, flares) =>
          poseBeam(
            beam,
            layers,
            flares,
            beamTime(beam, shot),
            reach,
            1 / size,
            made.map(({ places }) => places)
          )
        );
        for (const under of [true, false]) own.draw(select, time, fill * strength, 0, under);
      }
    },
  };
}

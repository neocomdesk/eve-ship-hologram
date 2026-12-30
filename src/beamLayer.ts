import type { Shot, Vec } from './battery.ts';
import { beamTime, loadedBeam, placings, poseBeam, reachOf } from './beam.ts';
import type { EffectBatch } from './effectLayer.ts';
import type { Program } from './gl.ts';
import type { Arms } from './modules.ts';
import type { Weapon } from './weapon.ts';

export function createBeamLayer(
  batch: () => EffectBatch,
  { centre, size }: { centre: ArrayLike<number>; size: number }
) {
  const batches = new Map<Weapon, EffectBatch>();
  const placed = (point: Vec) => point.map((value, axis) => (value - centre[axis]!) / size) as Vec;
  return {
    load({ weapon, draws }: Arms) {
      const { beam } = weapon.look;
      if (!beam || !draws || batches.has(weapon)) return;
      const made = batch();
      made.set([loadedBeam(beam, draws, 1 / size)]);
      batches.set(weapon, made);
    },
    draw(
      select: (program: Program) => void,
      shots: readonly Shot[],
      eye: ArrayLike<number>,
      time: number,
      fill: number
    ) {
      if (fill <= 0) return;
      for (const shot of shots) {
        const { beam } = shot.weapon.look;
        const own = batches.get(shot.weapon);
        const [first] = shot.stretches;
        if (!beam || !own || !first) continue;
        const to = placed(shot.to);
        const made = shot.stretches.map(({ from }) => placings(placed(from), to, 1 / size));
        const away = Math.hypot(...placed(first.from).map((value, i) => value - eye[i]!)) * size;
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
        for (const under of [true, false]) own.draw(select, time, fill, 0, under);
      }
    },
  };
}

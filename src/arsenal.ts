import { createBeamLayer, type BeamShot } from './beamLayer.ts';
import { createBattery, type GunMount, type HullPose, type Shot } from './battery.ts';
import type { EffectBatch } from './effectLayer.ts';
import type { Program } from './gl.ts';
import type { GunRig } from './gunRig.ts';
import { lineOfFire, type Solid } from './lineOfFire.ts';
import { createMissileLayer } from './missileLayer.ts';
import type { ActiveModule } from './moduleLooks.ts';
import type { Arms, MissileSpeeds } from './modules.ts';
import type { PointGlow } from './pointLights.ts';
import type { Posed } from './pose.ts';
import { createShipBeams } from './shipBeams.ts';
import { createSparkLayer } from './sparkLayer.ts';
import { createStretchLayer } from './stretchLayer.ts';
import { targetAt } from './target.ts';
import type { TurretLayer } from './turretLayer.ts';
import type { LoadedTurret, PlacedTurrets } from './turretLoad.ts';
import { INSTANCE_FLOATS } from './turrets.ts';
import { gunVertices } from './weapon.ts';

const PART = INSTANCE_FLOATS - 1;

export interface ArsenalHull extends Solid {
  centre: ArrayLike<number>;
  size: number;
  radius: number;
}

const mountsOf = ({ mounts: { data, count } }: PlacedTurrets): GunMount[] =>
  Array.from({ length: count }, (_, i) => {
    const row = data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS);
    return { matrix: row.subarray(0, 16), part: row[PART]! };
  });

const beamShots = (shots: readonly Shot[]): BeamShot[] =>
  shots.flatMap(({ weapon: { look }, stretches, to, since, ended, cycle }) =>
    look.beam
      ? [{ beam: look.beam, from: stretches.map(({ from }) => from), to, since, ended, cycle, strength: 1 }]
      : []
  );

export function createArsenal(
  gl: WebGL2RenderingContext,
  hull: ArsenalHull,
  layer: Pick<TurretLayer, 'arm' | 'aim'>,
  batch: () => EffectBatch
) {
  const clearOf = lineOfFire(hull);
  let posed: Posed | null = null;
  const clear = (from: ArrayLike<number>, to: ArrayLike<number>) => clearOf(from, to, posed);
  const manned = () => createBattery([], { clear });
  let battery = manned();
  let placed: PlacedTurrets[] = [];
  let rigs = new Map<LoadedTurret, GunRig[]>();
  let slots: ReadonlySet<number> = new Set();
  let speeds: MissileSpeeds | undefined;
  let shots: Shot[] = [];
  let stretches: ReturnType<typeof createStretchLayer> | null = null;
  const beams = createBeamLayer(batch, hull);
  const missiles = createMissileLayer(gl, hull);
  const sparks = createSparkLayer(gl, hull);
  const running = createShipBeams(hull);
  let held = false;
  let reaching: BeamShot[] = [];

  return {
    place(next: PlacedTurrets[]) {
      placed = next;
      battery = manned();
      battery.want(slots, speeds);
      rigs = new Map();
      shots = [];
      layer.aim(null);
    },
    arm(turret: LoadedTurret, arms: Arms) {
      const own = placed.find((candidate) => candidate.turret === turret);
      const vertices = gunVertices(arms.weapon.rig, turret.mesh.vertices);
      if (!own || !vertices || rigs.has(turret)) return;
      stretches ??= createStretchLayer(gl, hull);
      stretches.load(arms);
      if (arms.weapon.look.beam && arms.draws) beams.load(arms.weapon.look.beam, arms.draws);
      missiles.load(arms);
      sparks.load(arms);
      layer.arm(turret, vertices);
      const mounts = mountsOf(own);
      const taken: GunRig[] = [];
      for (const slot of new Set(own.mounts.slots)) {
        const held = mounts.flatMap((_, i) => (own.mounts.slots[i] === slot ? [i] : []));
        const made = battery.add({
          slot,
          weapon: arms.weapon,
          cycle: own.cycles?.[held[0]!] ?? 0,
          mounts: held.map((i) => mounts[i]!),
        });
        held.forEach((i, at) => (taken[i] = made[at]!));
      }
      rigs.set(turret, taken);
    },
    want(next: ReadonlySet<number>, flown?: MissileSpeeds) {
      slots = next;
      speeds = flown;
      battery.want(next, flown);
    },
    run(modules: readonly ActiveModule[], moving: boolean) {
      running.run(modules, moving);
      for (const { beam, draws } of running.looks) beams.load(beam, draws);
    },
    hold(on: boolean) {
      held = on;
      battery.hold(on);
    },
    stow() {
      held = true;
      reaching = [];
      battery.hold(true);
      battery.stow();
      shots = [];
      layer.aim(null);
    },
    recall() {
      missiles.clear();
      sparks.clear();
    },
    setSun: (towards: ArrayLike<number>) => missiles.setSun(towards),
    get aiming() {
      return battery.busy || missiles.busy || sparks.busy;
    },
    get busy() {
      return battery.busy || missiles.busy || sparks.busy || running.busy;
    },
    advance(elapsed: number, moving: boolean, pose: Posed | null, loop: number, seconds: number) {
      posed = pose;
      const hullPose: HullPose = pose;
      shots = battery.advance(
        elapsed,
        moving,
        hullPose,
        (after) => targetAt(seconds + after, hull.radius, hull.centre),
        loop
      );
      const target = targetAt(seconds, hull.radius, hull.centre);
      missiles.advance(elapsed, moving, shots, target);
      sparks.advance(elapsed, moving, shots);
      running.advance(elapsed, moving);
      reaching = held ? [] : running.shots(target);
      layer.aim(battery.busy ? rigs : null);
    },
    draw(select: (program: Program) => void, eye: ArrayLike<number>, time: number, fill: number) {
      missiles.draw(select, fill);
      stretches?.draw(select, shots, fill);
      beams.draw(select, [...beamShots(shots), ...reaching], eye, time, fill);
      sparks.draw(select, fill);
    },
    glows(): PointGlow[] {
      return shots.flatMap(({ weapon, stretches: fired }) =>
        fired.flatMap(({ from, light, stretch, time }) => {
          const lamp = weapon.look.stretches[stretch]!.light;
          if (!light || !lamp || time < 0) return [];
          const [amplitude = 0] = lamp.noise;
          const level = light.brightness * lamp.radius * (amplitude ? amplitude / 2 : 1);
          return level > 0
            ? [
                {
                  spot: [
                    ...from.map((value, axis) => (value - hull.centre[axis]!) / hull.size),
                    lamp.radius / hull.size,
                  ],
                  hue: light.color.map((value) => value * level),
                  inner: lamp.inner ?? 0,
                },
              ]
            : [];
        })
      );
    },
  };
}


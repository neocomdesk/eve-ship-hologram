import { describe, expect, it } from 'vitest';
import { createBattery, placedMount, type Vec } from './battery.ts';
import { readWeapon } from './weapon.ts';
import { gun, hanging, upright } from './testGuns.ts';
import { WARP_ENGINE_SECONDS } from './warpMix.ts';

const far: Vec = [0, 100, 1000];
const run = (
  battery: ReturnType<typeof createBattery>,
  seconds: number,
  { target = far, moving = true, step = 0.05 } = {}
) => {
  const fired: Vec[] = [];
  for (let spent = 0; spent < seconds - 1e-9; spent += step)
    for (const { stretches } of battery.advance(step, moving, null, () => target))
      for (const { from, time } of stretches) if (time === 0) fired.push(from);
  return fired;
};
const set = (change = {}) => ({
  slot: 0,
  weapon: gun(),
  cycle: 3,
  mounts: [upright(10), hanging(-10)],
  ...change,
});

describe('createBattery', () => {
  it('rests until its slot is switched on', () => {
    const battery = createBattery([set()]);
    expect(battery.busy).toBe(false);
    battery.want(new Set([1]));
    expect(battery.busy).toBe(false);
    battery.want(new Set([0]));
    expect(battery.busy).toBe(true);
  });

  it('tracks for a second, then fires every cycle', () => {
    const battery = createBattery([set()]);
    battery.want(new Set([0]));
    expect(run(battery, 0.9)).toHaveLength(0);
    expect(run(battery, 0.4)).toHaveLength(1);
    expect(run(battery, 2.4)).toHaveLength(0);
    expect(run(battery, 0.6)).toHaveLength(1);
  });

  it('fires only the turret of the slot that faces the target most', () => {
    const battery = createBattery([set()]);
    battery.want(new Set([0]));
    expect(run(battery, 1.5)[0]![0]).toBeCloseTo(10, 0);
    const below = createBattery([set()]);
    below.want(new Set([0]));
    expect(run(below, 1.5, { target: [0, -100, 1000] })[0]![0]).toBeCloseTo(-10, 0);
  });

  it('takes the next turret when the hull is in the way, and none when it always is', () => {
    const weapon = gun();
    const mounts = [upright(10), upright(20)];
    const passes = createBattery([set({ weapon, mounts })], { clear: ([x]) => x! > 15 });
    passes.want(new Set([0]));
    expect(run(passes, 1.5)[0]![0]).toBeCloseTo(20, 0);
    const blocked = createBattery([set({ weapon, mounts })], { clear: () => false });
    blocked.want(new Set([0]));
    expect(run(blocked, 5)).toHaveLength(0);
    expect(blocked.busy).toBe(true);
  });

  it('lets the last shot finish and then folds back to rest', () => {
    const battery = createBattery([set()]);
    battery.want(new Set([0]));
    run(battery, 1.2);
    battery.want(new Set());
    expect(battery.advance(0.05, true, null, () => far)).toHaveLength(1);
    run(battery, 3);
    expect(battery.busy).toBe(false);
  });

  it('stops at once and stands down when held, as in warp', () => {
    const battery = createBattery([set()]);
    battery.want(new Set([0]));
    run(battery, 1.2);
    battery.hold(true);
    expect(battery.advance(0.05, true, null, () => far)).toHaveLength(0);
    run(battery, 1);
    expect(battery.busy).toBe(false);
    expect(WARP_ENGINE_SECONDS).toBeGreaterThan(1);
    battery.hold(false);
    expect(run(battery, 1.4)).toHaveLength(1);
  });

  it('gives a shot the speed its slot has as it fires, and keeps it', () => {
    const battery = createBattery([set()]);
    const shots = (seconds: number) => {
      run(battery, seconds);
      return battery.advance(0.05, true, null, () => far);
    };
    battery.want(new Set([0]), { 0: 8600 });
    expect(shots(1.1)).toMatchObject([{ speed: 8600 }]);
    battery.want(new Set([0]), { 1: 5000 });
    expect(shots(0.1)).toMatchObject([{ speed: 8600 }]);
    expect(shots(2.9)[0]!.speed).toBeUndefined();
  });

  it('is at rest at once when stowed', () => {
    const battery = createBattery([set()]);
    battery.want(new Set([0]));
    run(battery, 1.2);
    battery.hold(true);
    battery.stow();
    expect(battery.busy).toBe(false);
  });

  it('aims at once and never fires when nothing moves', () => {
    const battery = createBattery([set()]);
    battery.want(new Set([0]));
    expect(run(battery, 5, { moving: false })).toHaveLength(0);
    battery.want(new Set());
    run(battery, 0.05, { moving: false });
    expect(battery.busy).toBe(false);
  });

  it('goes round the muzzles shot by shot', () => {
    const { look } = gun();
    const [stretch] = look.stretches;
    const weapon = gun({ cycle: [2, 1], look: { ...look, stretches: [stretch!, stretch!] } });
    weapon.rig.fires = [weapon.rig.fires[0]!, weapon.rig.fires[0]!];
    const battery = createBattery([set({ weapon })]);
    battery.want(new Set([0]));
    const stretches: number[] = [];
    for (let i = 0; i < 220; i++)
      for (const shot of battery.advance(0.05, true, null, () => far))
        for (const { stretch: which, time } of shot.stretches)
          if (time === 0) stretches.push(which);
    expect(stretches).toEqual([0, 1, 0, 1]);
  });

  it('keeps a looping beam on until it is switched off', () => {
    const { look } = gun();
    const battery = createBattery([set({ weapon: gun({ look: { ...look, loops: true } }) })]);
    battery.want(new Set([0]));
    expect(run(battery, 10)).toHaveLength(1);
    expect(battery.advance(0.05, true, null, () => far)).toHaveLength(1);
    battery.want(new Set());
    expect(battery.advance(0.05, true, null, () => far)).toHaveLength(0);
  });
});

describe('placedMount', () => {
  it('rides the hull part it stands on', () => {
    const s = Math.SQRT1_2;
    const hull = {
      turns: Float32Array.from([0, 0, 0, 1, 0, s, 0, s]),
      shifts: Float32Array.from([0, 0, 0, 0, 5, 0]),
    };
    const { place, aim } = placedMount({ ...upright(1), part: 1 }, hull);
    const at = place([0, 0, 0]);
    [0, 5, -1].forEach((value, i) => expect(at[i]).toBeCloseTo(value));
    const seen = aim([100, 5, -1]);
    [0, 0, 100].forEach((value, i) => expect(seen[i]).toBeCloseTo(value, 3));
  });

  it('lets a beam open, hold and close, and cuts it off for warp', () => {
    const plain = gun();
    const beam = { start: [0, 1], stop: [2, 3], times: [0, 3], count: 2, flares: [] };
    const weapon = {
      ...plain,
      look: {
        kind: 'beam',
        loops: true,
        maps: [],
        stretches: [0, 1].map(() => ({ delay: 0, quads: 0, constants: [], curves: [] })),
        beam,
      },
    } as unknown as typeof plain;
    const battery = createBattery([set({ weapon })]);
    const shots = (seconds: number) => {
      let last: ReturnType<typeof battery.advance> = [];
      for (let spent = 0; spent < seconds - 1e-9; spent += 0.05)
        last = battery.advance(0.05, true, null, () => far);
      return last;
    };
    battery.want(new Set([0]));
    expect(shots(3)).toMatchObject([{ ended: null }]);
    expect(shots(0.05)[0]!.stretches).toHaveLength(2);
    battery.want(new Set());
    expect(shots(0.5)[0]!.ended).toBeCloseTo(0.45, 1);
    expect(shots(1)).toHaveLength(0);
    battery.want(new Set([0]));
    expect(shots(3)).toHaveLength(1);
    battery.hold(true);
    expect(shots(0.05)).toHaveLength(0);
  });

  it('fires a launcher from the turret that faces the target most, wherever it points', () => {
    const { look, ...rest } = gun();
    const missile = {
      speed: 1000, length: 8, width: 1, eject: [0.3, 250], acceleration: 1, burst: 0,
      wander: [0, 1], lights: [], trails: [],
    };
    const maps = ['skin', 'glow', 'noise', 'atlas', 'clouds'];
    const stretches = look.stretches.map(({ delay }) => ({ delay }));
    const weapon = readWeapon({ ...rest, look: { kind: 'missile', maps, stretches, missile } })!;
    expect(weapon.look.kind).toBe('missile');
    expect(readWeapon({ ...rest, look: { kind: 'missile', maps, stretches } })).toBeNull();
    const battery = createBattery([set({ weapon, mounts: [hanging(-10)] })], { clear: () => false });
    battery.want(new Set([0]));
    let shot;
    for (let spent = 0; spent < 1.5 && !shot; spent += 0.05)
      [shot] = battery.advance(0.05, true, null, () => far);
    const { from, facing } = shot!.stretches[0]!;
    expect(from[0]).toBeCloseTo(-10, 0);
    expect(Math.hypot(...facing)).toBeCloseTo(1);
  });
});

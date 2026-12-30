import { describe, expect, it } from 'vitest';
import type { ActiveModule } from './moduleLooks.ts';
import { createShipBeams, edgeToward, halfSizes, pulseTime, type BeamLook } from './shipBeams.ts';

const look = (rest: Partial<BeamLook> = {}) =>
  ({ kind: 'beam', beam: { start: [0, 3], repeats: true }, paced: true, bounds: 1, ...rest }) as BeamLook;
const module = (id: number, own: BeamLook, cycle = 6): ActiveModule => ({
  id,
  kind: 'remoteRepair',
  cycle,
  look: own,
});
const box = Float32Array.from([
  ...[-100, 20, 300, 0, 0, 0, 0, 0],
  ...[50, -40, 100, 0, 0, 0, 0, 0],
]);

describe('the edge a ship beam starts from', () => {
  it('is the ellipsoid of the hull, from its own origin', () => {
    expect(halfSizes(box)).toEqual([100, 40, 300]);
    expect(edgeToward([100, 40, 300], 1.2, [0, 0, 5000])).toEqual([0, 0, 360]);
    const [x, y, z] = edgeToward([100, 40, 300], 1, [3000, 0, 4000]);
    expect(y).toBe(0);
    expect((x / 100) ** 2 + (z / 300) ** 2).toBeCloseTo(1);
    expect(x / z).toBeCloseTo(0.75);
  });

  it('is the middle of a hull as small as a drone', () => {
    expect(edgeToward([100, 4, 100], 1, [0, 0, 500])).toEqual([0, 0, 0]);
  });
});

describe('pulseTime', () => {
  it('spreads one pulse over the cycle, or repeats it at its own pace', () => {
    const moment = { since: 8, cycle: 6, strength: 1 };
    expect(pulseTime(look(), moment)).toBeCloseTo(1);
    expect(pulseTime(look({ paced: false }), moment)).toBe(2);
  });
});

describe('createShipBeams', () => {
  it('shoots from the hull at the target while its module runs, then fades', () => {
    const beams = createShipBeams({ vertexData: box });
    const own = look();
    beams.run([module(1, own)], true);
    beams.advance(2, true);
    expect(beams.looks).toEqual([own]);
    expect(beams.shots([0, 0, 5000])).toEqual([
      { beam: own.beam, to: [0, 0, 5000], from: [[0, 0, 300]], since: 1, ended: null, cycle: 0, strength: 1 },
    ]);
    beams.run([], true);
    beams.advance(0.25, true);
    expect(beams.shots([0, 0, 5000])[0]!.strength).toBeCloseTo(0.5);
    beams.advance(0.5, true);
    expect(beams.busy).toBe(false);
  });

  it('shows nothing on a ship that stands still, as a gun does not fire', () => {
    const beams = createShipBeams({ vertexData: box });
    beams.run([module(1, look())], false);
    beams.advance(0, false);
    expect(beams.shots([0, 0, 5000])).toEqual([]);
  });
});

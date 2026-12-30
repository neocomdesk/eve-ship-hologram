import { describe, expect, it } from 'vitest';
import { DEFAULT_SUN, sunAxes, type SunPosition } from './sun.ts';

const dot = (a: readonly number[], b: readonly number[]) =>
  a.reduce((total, value, i) => total + value * b[i]!, 0);
const near = (found: readonly number[], wanted: readonly number[]) =>
  found.forEach((value, i) => expect(value).toBeCloseTo(wanted[i]!, 6));

describe('sunAxes', () => {
  it("rests where the game's fitting scene has its sun: above, ahead and to port", () => {
    const length = Math.hypot(0.539, 0.539, 0.647);
    near(sunAxes(null).towards, [0.539 / length, 0.539 / length, 0.647 / length]);
    near(sunAxes(DEFAULT_SUN).towards, sunAxes(null).towards);
  });

  it('turns clockwise seen from above, from the bow (+z) by starboard (-x)', () => {
    near(sunAxes({ direction: 0, height: 0 }).towards, [0, 0, 1]);
    near(sunAxes({ direction: 90, height: 0 }).towards, [-1, 0, 0]);
    near(sunAxes({ direction: 180, height: 0 }).towards, [0, 0, -1]);
    near(sunAxes({ direction: 270, height: 0 }).towards, [1, 0, 0]);
  });

  it('goes round past a full turn, and stops straight above and below', () => {
    near(
      sunAxes({ direction: -90, height: 20 }).towards,
      sunAxes({ direction: 270, height: 20 }).towards
    );
    near(sunAxes({ direction: 0, height: 120 }).towards, [0, 1, 0]);
    near(sunAxes({ direction: 0, height: -120 }).towards, [0, -1, 0]);
  });

  it.each([null, ...[-90, -30, 0, 45, 90].map((height) => ({ direction: 200, height }))])(
    'gives the shadow map three square axes at %o',
    (sun: SunPosition | null) => {
      const { towards, right, up } = sunAxes(sun);
      for (const axis of [towards, right, up]) expect(dot(axis, axis)).toBeCloseTo(1, 6);
      expect(dot(towards, right)).toBeCloseTo(0, 6);
      expect(dot(towards, up)).toBeCloseTo(0, 6);
      expect(dot(right, up)).toBeCloseTo(0, 6);
    }
  );

  it('takes the default for a value that is not a number', () => {
    near(sunAxes({ direction: NaN, height: NaN }).towards, sunAxes(null).towards);
  });
});

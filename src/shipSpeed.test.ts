import { describe, expect, it } from 'vitest';
import { readFlight, warpExit } from './shipSpeed.ts';
import { warpSequence } from './warpMix.ts';

const CORMORANT = [4.5, 250, 4.726] as const;

describe('warpExit', () => {
  const exit = warpExit(CORMORANT);

  it('decelerates in warp from the end of the tunnel until it drops out', () => {
    expect(exit.dropsOut).toBeCloseTo(Math.log((1e-5 * 3 * 149597870700 * 4.5) / 100) / 1.5, 3);
    expect(exit.speedRatio(0)).toBeGreaterThan(1000);
    expect(exit.speedRatio(exit.dropsOut)).toBeCloseTo(100 / 250);
  });

  it('coasts to a stop on the ship agility after dropping out', () => {
    expect(exit.speedRatio(exit.dropsOut + 4.726)).toBeCloseTo((100 / 250) * Math.exp(-1));
  });

  it('drops a slow ship out at half its top speed, and caps the deceleration', () => {
    const slow = warpExit([9, 80, 10]);
    expect(slow.speedRatio(slow.dropsOut)).toBeCloseTo(0.5);
    expect(slow.dropsOut).toBeCloseTo(Math.log((1e-5 * 3 * 149597870700 * 9) / 40) / 2, 3);
  });
});

describe('readFlight', () => {
  it('takes three positive numbers only', () => {
    expect(readFlight([4.5, 250, 4.7])).toEqual([4.5, 250, 4.7]);
    for (const wrong of [undefined, [4.5, 250], [4.5, 0, 4.7], [4.5, 250, NaN], 'x'])
      expect(readFlight(wrong)).toBeNull();
  });
});

describe('leaving warp as the ship flies it', () => {
  const rise = [0, 0.06, 0.12, 0.18, 0.23, 0.42, 0.62, 0.81, 1];
  const flown = () => {
    const warp = warpSequence();
    warp.tune({ step: 1, outOf: [1, 1, 0], flight: CORMORANT, rise });
    warp.set(true, false, 1, 0);
    return warp;
  };
  const { dropsOut } = warpExit(CORMORANT);

  it('keeps flames, lamps and colour until the ship drops out, then moves the hull', () => {
    const warp = flown();
    expect(warp.set(false, true, 6, 10)).toBeCloseTo(10 + dropsOut);
    const held = 10 + dropsOut - 2;
    expect([warp.engines(held), warp.lamps(held), warp.colour(held), warp.body(held)]).toEqual([
      1, 1, 1, 1,
    ]);
  });

  it('lets flames and lamps follow the speed after dropping out', () => {
    const warp = flown();
    warp.set(false, true, 6, 10);
    const dropped = 10 + dropsOut;
    expect(warp.engines(dropped)).toBeCloseTo(0.8 * 0.4);
    expect(warp.lamps(dropped)).toBeCloseTo(0.06 + (0.12 - 0.06) * 0.6);
    expect(warp.engines(dropped + 4.726)).toBeCloseTo((0.8 * 0.4) / Math.E);
    expect(warp.moving(dropped + 7)).toBe(true);
    expect(warp.moving(dropped + 60)).toBe(false);
  });

  it('turns the engines back up from where they were when warp is asked for again', () => {
    const warp = flown();
    warp.set(false, true, 6, 10);
    const dropped = 10 + dropsOut;
    warp.set(true, true, 6, dropped);
    expect(warp.engines(dropped)).toBeCloseTo(0.32);
    expect(warp.engines(dropped + 60)).toBe(1);
    expect(warp.lamps(dropped + 60)).toBe(1);
  });

  it('keeps the short ramp when warp is left before it was reached', () => {
    const warp = warpSequence();
    warp.tune({ flight: CORMORANT });
    warp.set(true, true, 6, 10);
    expect(warp.set(false, true, 6, 11)).toBe(12.5);
  });
});

import { describe, expect, it } from 'vitest';
import { createRuns, kick } from './moduleRuns.ts';

describe('kick', () => {
  it('swells and dies away within its span, and shows nothing outside it', () => {
    expect(kick(0)).toBe(0);
    expect(kick(1)).toBe(0);
    expect(kick(-1)).toBe(0);
    expect(kick(0.5 ** (1 / 0.66))).toBeCloseTo(1);
    expect(kick(0.1)).toBeLessThan(kick(0.2));
  });
});

const boosters = (...ids: number[]) => ids.map((id) => ({ id, cycle: 4 }));

describe('createRuns', () => {
  it('kicks for a quarter of each cycle, again with every cycle', () => {
    const runs = createRuns();
    runs.want(boosters(1), true);
    runs.advance(0.35, true);
    const first = runs.kick();
    expect(first).toBeGreaterThan(0.9);
    runs.advance(1, true);
    expect(runs.kick()).toBe(0);
    expect(runs.busy).toBe(true);
    runs.advance(3, true);
    expect(runs.kick()).toBeCloseTo(first);
  });

  it('keeps a running module on its own cycle when another starts', () => {
    const runs = createRuns();
    runs.want(boosters(1), true);
    runs.advance(2, true);
    runs.want(boosters(1, 2), true);
    runs.advance(0.35, true);
    expect(runs.kick()).toBeGreaterThan(0.9);
    runs.want(boosters(1), true);
    runs.advance(1.8, true);
    expect(runs.kick()).toBeGreaterThan(0);
  });

  it('fades out at once when it is switched off, and then is done', () => {
    const runs = createRuns();
    runs.want(boosters(1), true);
    runs.advance(0.35, true);
    const lit = runs.kick();
    runs.want([], true);
    runs.advance(0.1, true);
    expect(runs.kick()).toBeGreaterThan(0);
    expect(runs.kick()).toBeLessThan(lit);
    runs.advance(1, true);
    expect(runs.kick()).toBe(0);
    expect(runs.busy).toBe(false);
  });

  it('rises over a quarter of the cycle and holds', () => {
    const runs = createRuns();
    runs.want([{ id: 1, cycle: 20 }], true);
    runs.advance(2.5, true);
    expect(runs.level()).toBeCloseTo(0.5);
    runs.advance(30, true);
    expect(runs.level()).toBe(1);
    runs.want([], true);
    runs.advance(2.5, true);
    expect(runs.level()).toBeCloseTo(0.5);
    runs.advance(3, true);
    expect(runs.level()).toBe(0);
    expect(runs.busy).toBe(false);
  });

  it('stands at its brightest on a ship that keeps still', () => {
    const runs = createRuns();
    runs.want(boosters(1), false);
    runs.advance(5, false);
    expect(runs.kick()).toBe(1);
    expect(runs.level()).toBe(1);
    expect(runs.plays(10)).toEqual([{ time: 2.5, strength: 1 }]);
    runs.want([], false);
    runs.advance(0, false);
    expect(runs.kick()).toBe(0);
    expect(runs.busy).toBe(false);
  });

  it('plays from the start of each cycle', () => {
    const runs = createRuns();
    runs.want([{ id: 1, cycle: 12 }], true);
    runs.advance(13, true);
    expect(runs.plays(10)).toEqual([{ time: 1, strength: 1 }]);
    runs.advance(10.5, true);
    expect(runs.plays(10)).toEqual([]);
  });

  it('takes ten seconds for a module that names no cycle', () => {
    const runs = createRuns();
    runs.want([{ id: 1, cycle: 0 }], true);
    runs.advance(11, true);
    expect(runs.plays(10)).toEqual([{ time: 1, strength: 1 }]);
  });
});

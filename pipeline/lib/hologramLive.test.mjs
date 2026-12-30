import { describe, expect, it } from 'vitest';
import { signalAt } from '../../src/signals.ts';
import { effectEntry } from './hologramEffectEntry.mjs';
import { enliven, fitAt, fitted, SAMPLE_TIMES, sampled, signalRow, steadyRate, tabled } from './hologramLive.mjs';

const wave = ['noise', 't', 1, 1, 1];
const blink = ['loop', [0, 0, 5, 0, 5, 1, 9, 1], 't'];
const read = (signal) => SAMPLE_TIMES.map(signalAt(signal));

describe('fitted', () => {
  it('finds the signal a value follows, its scale and its offset', () => {
    const table = tabled([wave, blink]);
    const fit = fitted(read(wave).map((value) => 3 * value - 1), table);
    expect(fit.signal).toEqual(wave);
    expect(fit.scale).toBeCloseTo(3);
    expect(fit.offset).toBeCloseTo(-1);
  });

  it('finds the two signals a value is the product of', () => {
    const table = tabled([wave, blink]);
    const both = read(wave).map((value, i) => 2 * value * read(blink)[i]);
    expect(fitted(both, table)).toMatchObject({ signal: expect.arrayContaining(['*']) });
  });

  it('gives nothing for a value that follows none of them', () => {
    expect(fitted(read(['sin', 't']), tabled([wave, blink]))).toBeNull();
  });
});

describe('signalRow', () => {
  it('samples a signal once, however many lights repeat it', () => {
    const blink = () => ['+', ['sin', ['*', 't', 2]], 1];
    const row = signalRow(blink());
    expect(signalRow(blink())).toBe(row);
    expect(row.values).toEqual(SAMPLE_TIMES.map(signalAt(blink())));
    expect(tabled([blink(), blink()])).toEqual([row]);
    expect(tabled([1])).toEqual([]);
  });
});

describe('steadyRate', () => {
  it('is the speed of a texture that slides whole turns over a loop', () => {
    const slide = { signal: ['loop', [0, 0, 8, 1], 't'], scale: -2, offset: 0.25 };
    const { rate, rest } = steadyRate(slide);
    expect(rate).toBeCloseTo(-0.25);
    expect(((rest % 1) + 1) % 1).toBeCloseTo(0.25);
  });

  it('is nothing where the loop ends part way round the texture', () => {
    expect(steadyRate({ signal: ['loop', [0, 0, 8, 1], 't'], scale: 0.5, offset: 0 })).toBeNull();
  });
});

describe('enliven', () => {
  const node = {};
  const drawing = (state, flares) => () => ({
    visits: [[node, 0, 0, 0, 0]],
    layers: [],
    halos: [],
    turned: [],
    flares: flares(state),
  });
  const flare = (light) => ({ at: [0, 0, 0], size: [1, 1], light: [light, light / 2, 0] });
  const live = (target, signal) => [
    { target, name: 'level', axis: null, signal, at: signalAt(signal) },
  ];

  it('gives a flare the signal its light follows and leaves its rest alone', () => {
    const state = { level: 0.5 };
    const taken = sampled(drawing(state, ({ level }) => [flare(level)]), live(state, wave));
    expect(state.level).toBe(0.5);
    expect(enliven(taken, tabled([wave]))).toEqual([]);
    const [held] = taken.items.get(node).values();
    expect(held.light[0]).toBe(0.5);
    expect(held.live.map(([slot]) => slot)).toEqual([5, 6]);
    expect(fitAt(held.live[1][1], 7.3)).toBeCloseTo(signalAt(wave)(7.3) / 2);
  });

  it('adds a flare that is dark at rest and lights up later', () => {
    const state = { level: 0 };
    const draw = drawing(state, ({ level }) => (level > 0 ? [flare(level)] : []));
    const [[list, born]] = enliven(sampled(draw, live(state, blink)), tabled([blink]));
    expect(list).toBe('flares');
    expect(born.light.every((value) => Math.abs(value) < 1e-6)).toBe(true);
    expect(fitAt(born.live[0][1], 6)).toBeCloseTo(1);
  });

  it('writes what is dark at rest apart, so a viewer that cannot follow it leaves it out', () => {
    const state = { level: 0 };
    const draw = drawing(state, ({ level }) => (level > 0 ? [flare(level)] : []));
    const born = enliven(sampled(draw, live(state, blink)), tabled([blink])).map(([, item]) => item);
    const flares = [flare(1), ...born];
    const { entry } = effectEntry({ layers: [], flares }, new Map(), new Map(), [0, 0, 0], 1);
    expect(entry.flares).toHaveLength(1);
    expect(entry.signals).toBeUndefined();
    expect(entry.spares.flares).toHaveLength(1);
    expect(entry.spares.flareLive.length).toBeGreaterThan(0);
  });
});

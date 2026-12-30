import { describe, expect, it } from 'vitest';
import { createLive, flareWrites, layerWrites, type LiveLayer } from './live.ts';

const layer = (): LiveLayer => ({
  color: Float32Array.of(1, 2, 0),
  fresnel: Float32Array.of(1, -4, 0),
  alpha: 0.5,
  frameNow: new Float32Array(9).fill(1),
  origin: new Float32Array(3),
  transforms: new Float32Array(12),
  rests: new Float32Array(6),
  second: null,
  motion: { time: 0 },
});

describe('createLive', () => {
  it('scales a run of a layer by its signal, and puts it back at rest', () => {
    const lit = layer();
    const live = createLive([{ signals: ['t'], writes: layerWrites(lit, [0, 0, 2, 0.5, 1]) }]);
    expect(live.apply(2)).toBe(true);
    expect([...lit.color]).toEqual([2, 4, 0]);
    expect(live.apply(2)).toBe(false);
    live.apply(0);
    expect([...lit.color]).toEqual([1, 2, 0]);
  });

  it('writes a value of its own where a run holds none to scale', () => {
    const lit = layer();
    const runs = [0, 2, 0, 3, 1, 0, 6, 0, 0.1, 0, 0, 62, 0, 1, 0, 0, 31, 0, 2, 0];
    createLive([{ signals: ['t'], writes: layerWrites(lit, runs) }]).apply(2);
    expect(lit.color[2]).toBe(7);
    expect(lit.alpha).toBeCloseTo(0.2);
    expect(lit.motion?.time).toBe(2);
    expect(lit.rests[0]).toBe(4);
  });

  it('writes the same part of several flares, past the flares of the sets before', () => {
    const flares = Float32Array.from({ length: 12 }, (_, i) => i);
    const writes = flareWrites(flares, 1, 3, [0, 0, 2, 1, 2, 1, 0]);
    createLive([{ signals: ['t'], writes }]).apply(10);
    expect([...flares]).toEqual([0, 1, 2, 3, 40, 50, 6, 70, 80, 9, 10, 11]);
  });

  it('leaves out what it cannot read', () => {
    const lit = layer();
    expect(layerWrites(lit, 'x')).toEqual([]);
    expect(layerWrites(lit, [0, 0, 1])).toEqual([]);
    expect(layerWrites(lit, [0, 40, 0, 1, 1])).toEqual([]);
    const writes = layerWrites(lit, [0, 0, 0, 1, 1]);
    expect(createLive([{ signals: [['nope']], writes }]).count).toBe(0);
  });
});

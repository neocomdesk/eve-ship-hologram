import { describe, expect, it } from 'vitest';
import { beamSeconds, beamTime, loadedBeam, placings, poseBeam, readBeam, reachOf, readShipBeam } from './beam.ts';
import { packEffects } from './effects.ts';
import { withTextures } from './played.ts';

const flareRow = (size: number) => [0, 0, 1, size, size, 1, 1, 1, ...Array.from({ length: 12 }, () => 0)];
const layer = (place: number[]) => ({
  mesh: 0,
  first: 0,
  count: 3,
  facing: 0,
  twoSided: 1,
  clamp: 0,
  maps: ['a', 'b', 'c'],
  frame: [2, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0],
  color: [1, 1, 1],
  fresnel: [1, 1, 0],
  transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
  scrolls: Array.from({ length: 12 }, () => 0),
  place,
  moves: { fresnel: [[1, 0, 0], [1, 1, 0], [1, 1, 0], [1, 0, 0]] },
});
const stored = () => ({
  kind: 'beam',
  start: [0.1, 1.1],
  stop: [2, 3],
  times: [0.1, 1.1, 2, 3],
  count: 1,
  draws: {
    meshes: [{ vertices: Array.from({ length: 24 }, () => 0), indices: [0, 1, 2] }],
    layers: [layer([0, 0]), layer([0, 1]), layer([0, 2])],
    flares: [],
  },
  flares: [{ place: [0, 2], rows: [flareRow(10)], far: [flareRow(5).map((v, i) => (i === 3 ? v : 0))] }],
});

describe('a beam', () => {
  it('reads one whose rows fit its times and places, and nothing else', () => {
    expect(readBeam(stored())).toMatchObject({ count: 1, repeats: false });
    expect(readBeam({ ...stored(), start: [1] })).toBeNull();
    expect(readBeam({ ...stored(), times: [0, 1] })).toBeNull();
    expect(readBeam({ ...stored(), count: 0 })).toBeNull();
    const lost = stored();
    lost.draws.layers[0]!.place = [1, 0];
    expect(readBeam(lost)).toBeNull();
    const short = stored();
    short.flares[0]!.rows = [[1, 2]];
    expect(readBeam(short)).toBeNull();
  });

  it('opens, holds and closes, or plays again each cycle', () => {
    const beam = readBeam(stored())!;
    expect(beamSeconds(beam)).toEqual({ opens: 1, closes: 1 });
    expect(beamTime(beam, { since: 0.5, ended: null, cycle: 60 })).toBeCloseTo(0.6);
    expect(beamTime(beam, { since: 40, ended: null, cycle: 60 })).toBe(1.1);
    expect(beamTime(beam, { since: 40, ended: 0.4, cycle: 60 })).toBeCloseTo(2.4);
    const pulse = { start: [0, 5] as [number, number], repeats: true };
    expect(beamTime(pulse, { since: 6, ended: null, cycle: 5 })).toBe(1);
  });

  it('loops its hold once open, and stops at once', () => {
    const beam = readBeam({ ...stored(), stop: undefined, hold: [2, 3] })!;
    expect(beamSeconds(beam)).toEqual({ opens: 0, closes: 0 });
    expect(beamTime(beam, { since: 0.5, ended: null, cycle: 60 })).toBeCloseTo(0.6);
    expect(beamTime(beam, { since: 3.4, ended: null, cycle: 60 })).toBeCloseTo(2.4);
    expect(readBeam({ ...stored(), hold: [3, 2] })).toBeNull();
  });

  it('reads the beam of a module on the ship, with where it starts and how it is paced', () => {
    const file = { ...stored(), paced: true, bounds: 1.2 };
    expect(readShipBeam(file)).toMatchObject({ paced: true, bounds: 1.2, beam: { count: 1 } });
    expect(readShipBeam(stored())).toBeNull();
    expect(readShipBeam({ ...file, bounds: 0 })).toBeNull();
    expect(readShipBeam({ ...file, start: [1, 1] })).toBeNull();
  });

  it('grows its ends with the camera and its length with the target', () => {
    expect(reachOf(10, 5000)).toEqual({ far: 0, long: 0 });
    expect(reachOf(9000, 25000)).toEqual({ far: 1, long: 1 });
  });

  it('stands at the muzzle, along the way and at the target', () => {
    const { places, length } = placings([0, 0, 0], [4, 0, 0], 0.5);
    const [muzzle, span, end] = places;
    expect(length).toBe(4);
    expect(muzzle!.axes[2]).toEqual([1, 0, 0]);
    expect(span!.at).toEqual([2, 0, 0]);
    expect(Math.hypot(...span!.axes[2])).toBe(8);
    expect(end!.at).toEqual([4, 0, 0]);
    expect(end!.axes[2][0]).toBe(-1);
  });

  it('keeps square axes for a target straight behind', () => {
    const [muzzle] = placings([0, 0, 0], [0, 0, -3], 1).places;
    expect(muzzle!.axes[2]).toEqual([0, 0, -1]);
  });

  it('poses each layer and flare at its place, at the size of the hull', () => {
    const beam = readBeam(stored())!;
    const images = new Map(['a', 'b', 'c'].map((name) => [name, {} as ImageBitmap]));
    const packed = packEffects([loadedBeam(beam, withTextures(beam.draws, images), 0.1)]);
    const { places } = placings([0, 0, 0], [0, 0, 6], 0.1);
    for (let again = 0; again < 2; again++)
      poseBeam(beam, packed.layers, packed.flares, 1.1, { far: 1, long: 0 }, 0.1, [places]);
    const spans = packed.layers.map(({ frameNow }) => Math.hypot(...frameNow.slice(6, 9)));
    expect(spans.map((value) => +value.toFixed(3)).sort()).toEqual([0.1, 0.1, 6]);
    expect(packed.layers.every(({ fresnel }) => fresnel[1] === 1)).toBe(true);
    expect(packed.flares[2]).toBeCloseTo(5.9);
    expect(packed.flares[3]).toBeCloseTo(1.5);
    expect(packed.flares[4]).toBeCloseTo(1);
  });
});

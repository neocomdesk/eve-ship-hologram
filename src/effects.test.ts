import { describe, expect, it } from 'vitest';
import {
  applyPulse,
  EFFECT_VERTEX_FLOATS,
  layerOffsets,
  FLARE_FLOATS,
  packEffects,
  readEffectDraws,
  withSpares,
  warpWeight,
  type EffectLayer,
  type EffectSet,
} from './effects.ts';

const vertex = (x: number) => [x, 0, 0, 0, 1, 0, 0.5, 0.5];
const layer = (over: Partial<EffectLayer<string>> = {}): EffectLayer<string> => ({
  mesh: 0,
  first: 0,
  count: 3,
  facing: 0,
  twoSided: 0,
  clamp: 0,
  maps: ['a', 'b', 'm'],
  frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, 4, 5, 6],
  color: [0.2, 0.6, 0.7],
  fresnel: [0.1, 3, 0.5],
  transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
  scrolls: [0, -0.14, 0, 0, 0, 0.1, 0, 0, 0, 0, 0, 0],
  ...over,
});
const set = (over: Partial<EffectSet<string>> = {}): EffectSet<string> => ({
  group: 'primary',
  meshes: [{ vertices: [...vertex(1), ...vertex(2), ...vertex(3)], indices: [0, 1, 2] }],
  layers: [layer()],
  flares: [],
  ...over,
});

describe('packEffects', () => {
  it('carries a depth fade, and none for a layer without one', () => {
    const faded = set({ layers: [layer({ soft: [0.5, 0, 0, 0.25] }), layer()] });
    expect(packEffects([faded]).layers.map(({ soft }) => [...soft])).toEqual([
      [0.5, 0, 0, 0.25],
      [0, 0, 0, 0],
    ]);
  });

  it('joins every mesh into one buffer, each layer pointing at its own triangles', () => {
    const second = set({
      meshes: [
        { vertices: [...vertex(4), ...vertex(5), ...vertex(6)], indices: [0, 1, 2] },
        { vertices: [...vertex(7), ...vertex(8), ...vertex(9)], indices: [2, 1, 0, 0, 1, 2] },
      ],
      layers: [layer({ mesh: 1, first: 3 }), layer({ mesh: 0 })],
    });
    const { vertices, indices, layers } = packEffects([set(), second]);
    expect(vertices).toHaveLength(9 * EFFECT_VERTEX_FLOATS);
    expect([...vertices.filter((_, i) => i % EFFECT_VERTEX_FLOATS === 0)]).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect([...indices]).toEqual([0, 1, 2, 3, 4, 5, 8, 7, 6, 6, 7, 8]);
    expect(layers.map(({ first, count }) => [first, count])).toEqual([
      [0, 3],
      [9, 3],
      [3, 3],
    ]);
  });

  it('orders the sets always shown, then those at rest, then those in warp, and counts their flares', () => {
    const flare = (x: number) => [x, 0, 0, 1, 1, 1, 1, 1];
    const { layers, flares, flareRuns } = packEffects([
      set({ warp: 2, flares: [flare(3)] }),
      set({ flares: [flare(1)] }),
      set({ warp: 1, flares: [flare(2), flare(2)] }),
    ]);
    expect(layers.map((layer) => layer.warp)).toEqual([0, 1, 2]);
    expect(flareRuns).toEqual([1, 2, 1, 0, 0, 0, 0, 0, 0]);
    expect([0, 1, 2, 3].map((i) => flares[i * FLARE_FLOATS])).toEqual([1, 2, 2, 3]);
  });

  it('puts solid layers first, so none blacks out light in front of it', () => {
    const { layers } = packEffects([
      set({ layers: [layer({ count: 1 })] }),
      set({ warp: 1, layers: [layer({ count: 2 }), layer({ count: 3, solid: 1 })] }),
    ]);
    expect(layers.map(({ count, solid }) => [count, solid])).toEqual([
      [3, true],
      [1, false],
      [2, false],
    ]);
  });

  it('weighs a layer by the warp: whole, fading out, fading in', () => {
    expect([0, 1, 2].map((kind) => warpWeight(kind, 0.25))).toEqual([1, 0.75, 0.25]);
  });

  it('indexes past the 65,536 vertices 16 bits can reach', () => {
    const many = new Array<number>(70000 * EFFECT_VERTEX_FLOATS).fill(0);
    const { indices } = packEffects([set({ meshes: [{ vertices: many, indices: [] }] }), set()]);
    expect([...indices]).toEqual([70000, 70001, 70002]);
  });

  it('slides a texture at its drift where it has one', () => {
    const [packed] = packEffects([
      set({ layers: [layer({ scrolls: Array(12).fill(0), drift: [0.5, ...Array(11).fill(0)] })] }),
    ]).layers;
    expect(packed!.rates[0]).toBe(0.5);
  });

  it('carries the circles of a set with its kind, and refuses a row that is short', () => {
    const lines = [{ map: 'g', rows: [Array(15).fill(1)] }];
    const read = readEffectDraws({ meshes: [], layers: [], flares: [], lines });
    expect(packEffects([{ ...read!, warp: 2 }]).lines).toEqual([{ ...lines[0], warp: 2 }]);
    const short = [{ map: 'g', rows: [[1]] }];
    expect(readEffectDraws({ meshes: [], layers: [], flares: [], lines: short })).toBeNull();
  });

  it('draws what is dark at rest as a set of its own', () => {
    const spares = { meshes: [], layers: [], flares: [[1, 2]] };
    const sets = withSpares([{ group: 'a', meshes: [], layers: [], flares: [], spares }]);
    expect(sets).toEqual([
      { group: 'a', meshes: [], layers: [], flares: [] },
      { ...spares, group: 'a' },
    ]);
    expect(withSpares([{ group: 'a', meshes: [], layers: [], flares: [] }])).toHaveLength(1);
  });

  it('splits the frame into its turn and its place, and keeps the shader values', () => {
    const [packed] = packEffects([
      set({ layers: [layer({ facing: 1, twoSided: 1, clamp: 1 })] }),
    ]).layers;
    expect([...packed!.frame]).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    expect([...packed!.origin]).toEqual([4, 5, 6]);
    expect(packed).toMatchObject({
      facing: 1,
      twoSided: true,
      clamp: true,
      mirrored: false,
      single: 0,
      maps: ['a', 'b', 'm'],
    });
    expect(packed!.fresnel[1]).toBe(3);
    expect([...packed!.rates].map((rate) => Math.round(rate * 100))).toEqual([0, -14, 0, 10, 0, 0]);
    expect(packed!.offsets).toHaveLength(6);
    expect(packed!.transforms).toHaveLength(12);
    expect(packed!.color[0]).toBeCloseTo(0.2);
  });

  it('gives a one-map layer its map twice, and marks a mirrored frame', () => {
    const [packed] = packEffects([
      set({
        layers: [layer({ maps: ['a', 'm'], frame: [-1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] })],
      }),
    ]).layers;
    expect(packed).toMatchObject({ single: 1, maps: ['a', 'a', 'm'], mirrored: true });
  });

  it('carries the part a layer or flare rides on', () => {
    const packed = packEffects([
      set({
        layers: [layer(), layer({ part: 47 })],
        flares: [[...new Array(16).fill(1), 47]],
      }),
    ]);
    expect(packed.layers.map((drawn) => drawn.part)).toEqual([0, 47]);
    expect(packed.flares[16]).toBe(47);
  });

  it('leaves out a layer whose mesh or maps are missing, and packs the flares', () => {
    const packed = packEffects([
      set({
        layers: [layer({ mesh: 3 }), layer({ maps: ['a'] })],
        flares: [
          [1, 2, 3, 0.5, 0.25, 0.1, 0.2, 0.3],
          [4, 5, 6, 0.5, 0.25, 0.1, 0.2, 0.3],
        ],
      }),
    ]);
    expect(packed.layers).toEqual([]);
    expect(packed.flareCount).toBe(2);
    expect(packed.flares).toHaveLength(2 * FLARE_FLOATS);
    expect([...packed.flares.slice(FLARE_FLOATS, FLARE_FLOATS + 3)]).toEqual([4, 5, 6]);
    expect([...packed.flares.slice(8, FLARE_FLOATS)]).toEqual(new Array(FLARE_FLOATS - 8).fill(0));
    expect(packEffects([])).toMatchObject({ layers: [], flareCount: 0 });
  });
});

describe('transparent layers', () => {
  const entry = {
    meshes: set().meshes,
    layers: [layer(), layer({ solid: 1 })],
    alphaLayers: [layer({ alpha: 0.5, color: [0, 0, 0] })],
    flares: [],
  };

  it('are read from their own key and drawn over the solid meshes, under the added light', () => {
    const packed = packEffects([readEffectDraws(entry)!]);
    expect(packed.layers.map(({ solid, alpha }) => [solid, alpha])).toEqual([
      [true, 0],
      [false, 0.5],
      [false, 0],
    ]);
  });

  it('refuses a set whose transparent layer carries no alpha', () => {
    expect(readEffectDraws({ ...entry, alphaLayers: [layer()] })).toBeNull();
  });
});

describe('layerOffsets', () => {
  const packed = (over: Partial<EffectLayer<string>>) =>
    packEffects([set({ layers: [layer(over)] })]).layers[0]!;

  it('wraps each scroll to a part of a turn and adds where it rests', () => {
    const drawn = packed({ scrolls: [0.5, 0.25, 0.125, 0, 0, 0, 0, 0.5, -0.5, 0, 0, 0] });
    const offsets = layerOffsets(drawn, 7);
    expect(offsets).toBe(drawn.offsets);
    expect([...offsets]).toEqual([0.625, 0.75, 0, 0.5, -0.5, 0]);
  });

  it('lets a clamped mask run off its edge for good', () => {
    const drawn = packed({ clamp: 1, scrolls: [0.5, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0] });
    expect([...layerOffsets(drawn, 7)]).toEqual([0.5, 0, 0, 0, 3.5, 0]);
  });
});

describe('applyPulse', () => {
  const pulse = {
    length: 10,
    rows: [
      [0, 1, 1, 1, 1, 0.5, 0],
      [4, 1, 1, 1, 1, 0.5, 0],
      [6, 1, 3, 2, 1, 1.5, 0],
      [10, 1, 1, 1, 1, 0.5, 0],
    ],
  };
  const at = (time: number, over: Partial<EffectLayer<string>> = { pulse }) => {
    const [packed] = packEffects([set({ layers: [layer(over)] })]).layers;
    applyPulse(packed!, time);
    return [[...packed!.frameNow], [...packed!.fresnel]];
  };

  it('grows and lights the layer along its pulse, and starts over at the end of the loop', () => {
    expect(at(0)).toEqual([
      [1, 0, 0, 0, 1, 0, 0, 0, 1],
      [1, 0.5, 0],
    ]);
    expect(at(5)).toEqual([
      [1, 0, 0, 0, 2, 0, 0, 0, 1.5],
      [1, 1, 0],
    ]);
    expect(at(26)).toEqual([
      [1, 0, 0, 0, 3, 0, 0, 0, 2],
      [1, 1.5, 0],
    ]);
  });

  it('leaves a layer without a pulse as it is', () => {
    expect(at(5, { fresnel: [1, 2, 3] })).toEqual([
      [1, 0, 0, 0, 1, 0, 0, 0, 1],
      [1, 2, 3],
    ]);
  });

  it('refuses a set whose pulse it cannot read', () => {
    const drawn = (rows: number[][]) =>
      readEffectDraws({ ...set({ layers: [layer({ pulse: { length: 10, rows } })] }) });
    expect(drawn(pulse.rows)?.layers).toHaveLength(1);
    expect(drawn([[0, 1]])).toBeNull();
  });
});

describe('turned flares', () => {
  const entry = { meshes: [], layers: [], flares: [[1]], turned: [[2]] };

  it('are read beside the flares, and packed with them', () => {
    const packed = packEffects([readEffectDraws(entry)!]);
    expect(packed.flareCount).toBe(2);
    expect(packed.flares[FLARE_FLOATS]).toBe(2);
    expect(packed.flareRuns).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('are refused when they are not rows of numbers', () => {
    expect(readEffectDraws({ ...entry, turned: ['x'] })).toBeNull();
  });
});

describe('halo flares', () => {
  const entry = { meshes: [], layers: [], flares: [[1]], halos: [[2]] };

  it('are read beside the flares, and packed after them in the same warp run', () => {
    const read = readEffectDraws(entry)!;
    expect(read.halos).toEqual([[2]]);
    const packed = packEffects([read]);
    expect(packed.flareCount).toBe(2);
    expect(packed.flares[FLARE_FLOATS]).toBe(2);
    expect(packed.flareRuns).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('are refused when they are not rows of numbers', () => {
    expect(readEffectDraws({ ...entry, halos: ['x'] })).toBeNull();
  });
});

describe('layers and flares under their own keys', () => {
  const half = {
    alpha: 0.5,
    maps: ['c', 'd', 'n'],
    color: [1, 0, 0],
    fresnel: [0.3, -3, 0],
    transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
    scrolls: [0, 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
  const entry = set({
    layers: [],
    moreLayers: [layer({ alpha: 1, perVertex: 1, second: half })],
    gleams: [Array.from({ length: FLARE_FLOATS }, (_, i) => i)],
  });

  it('reads them, and an entry without them still', () => {
    expect(readEffectDraws(entry)?.moreLayers).toHaveLength(1);
    expect(readEffectDraws(set())?.moreLayers).toEqual([]);
    expect(readEffectDraws({ ...entry, moreLayers: [layer({ second: { ...half, maps: [] } })] }))
      .toBeNull();
  });

  it('packs the second half, the per-vertex edge and the soft flares', () => {
    const { layers, flareCount } = packEffects([entry]);
    expect(flareCount).toBe(1);
    expect(layers[0]).toMatchObject({ perVertex: true, twoSided: false });
    expect([...layers[0]!.second!.rates]).toEqual([0, expect.closeTo(0.2), 0, 0, 0, 0]);
    expect(packEffects([set({ layers: [layer({ twoSided: 1 })] })]).layers[0]).toMatchObject({
      perVertex: true,
      second: null,
    });
  });
});

describe('a four map layer whose first half has no alpha', () => {
  const half = {
    alpha: 0.5,
    maps: ['c', 'd', 'n'],
    color: [1, 0, 0],
    fresnel: [0.3, -3, 0],
    transforms: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
    scrolls: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };

  it('is still blended by its second half, and drawn before the added light', () => {
    const packed = packEffects([
      set({ layers: [layer()], moreLayers: [layer({ alpha: 0, second: half })] }),
    ]);
    expect(packed.layers.map(({ blended }) => blended)).toEqual([true, false]);
  });
});

describe('glass layers', () => {
  const glass = {
    maps: ['r', 'g'],
    diffuse: Array<number>(12).fill(0.5),
    fresnel: Array<number>(12).fill(1),
    gloss: [0.4, 0.4, 0.4, 0.4],
    glow: [1, 0, 0],
  };

  it('are read whole and packed with their two extra maps', () => {
    const entry = set({ layers: [], moreLayers: [layer({ alpha: 1, glass })] });
    const [packed] = packEffects([readEffectDraws(entry)!]).layers;
    expect(packed!.glass!.maps).toEqual(['r', 'g']);
    expect([...packed!.glass!.glow]).toEqual([1, 0, 0]);
    expect(
      readEffectDraws(set({ moreLayers: [layer({ glass: { ...glass, gloss: [] } })] }))
    ).toBeNull();
  });
});

describe('speed driven sets', () => {
  const kinds = (flight: { speed: number; colour: number }, siege = 0) =>
    [5, 6, 7, 8].map((kind) => warpWeight(kind, 0, siege, flight));

  it('crossfades from stopped to fast, then to the warp colour', () => {
    expect(kinds({ speed: 0, colour: 0 })).toEqual([1, 0, 0, 0]);
    expect(kinds({ speed: 1, colour: 0 })).toEqual([0, 1, 0, 0]);
    expect(kinds({ speed: 1, colour: 0.25 })).toEqual([0, 0.75, 0.25, 0]);
  });

  it('shows the siege set only while stopped', () => {
    expect(kinds({ speed: 0, colour: 0 }, 1)).toEqual([0, 0, 0, 1]);
    expect(kinds({ speed: 1, colour: 0 }, 1)).toEqual([0, 1, 0, 0]);
  });
});

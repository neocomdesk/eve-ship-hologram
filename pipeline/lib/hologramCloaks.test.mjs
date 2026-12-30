import { describe, expect, it } from 'vitest';
import { cloakLook, cloakMaps, cloakStarts, convertedCloak } from './hologramCloaks.mjs';

const fx = (name, values, maps) => ({
  effectFilePath: `res:/graphics/effect/managed/space/spaceobject/v5/fx/cloak/${name}.fx`,
  constParameters: Object.entries(values).map(([name, value]) => ({ name, value })),
  parameters: [],
  resources: Object.entries(maps).map(([name, resourcePath]) => ({ name, resourcePath })),
});
const curve = (...keys) => ({ keys: keys.map(([time, value]) => ({ time, value, interpolation: 1 })) });
const overlay = () => {
  const bend = fx('fxcloakdistortionv5', { HexFactors: [80, 0.66, 0, 0] }, { DistortionMap: 'res:/Hex.dds' });
  const factors = { name: 'DistortionFactors', value: [-0.19, 0.125, 1000, 0.06] };
  bend.parameters.push(factors);
  return {
    transparentEffects: [fx('fxtransitionv5', { FxColor: [1, 2, 6, 1], NoiseFactors: [0.25, 0.666, 0, 0] }, { GradientMap: 'res:/grad.dds', NoiseMap: 'res:/n.dds' })],
    additiveEffects: [fx('fxcloakv5', { FxColor: [0.4, 0.4, 0.4, 1] }, { Layer1Map: 'res:/white.dds' })],
    distortionEffects: [bend],
    curveSet: {
      bindings: [
        { sourceObject: curve([0, 0], [4.9, 1.13]), destinationAttribute: 'clipSphereFactor' },
        { sourceObject: curve([0, 1], [6, 0]), destinationAttribute: 'activationStrength' },
        { sourceObject: curve([0, 0.1], [60, 0.1]), destinationAttribute: 'value.x', destinationObject: factors },
      ],
    },
  };
};

describe('cloakLook', () => {
  it('reads the crossing, the shimmer, the bend and the curves that drive the ship', () => {
    const look = cloakLook(overlay());
    expect(look).toMatchObject({
      length: 6,
      hidden: [[0, 0], [4.9, 1.13]],
      lit: [[0, 1], [6, 0]],
      bent: [[0, 0.1], [60, 0.1]],
      noise: 'res:/n.dds#volume',
      crossings: [{ color: [1, 2, 6, 1], map: 'res:/grad.dds' }],
      bend: { cells: [80, 0.66, 0, 0], factors: [-0.19, 0.125, 1000, 0.06], map: 'res:/hex.dds' },
    });
    const files = new Map(cloakMaps(look).map((map) => [map, `file of ${map}`]));
    expect(convertedCloak(look, files).bend.map).toBe('file of res:/hex.dds');
    files.delete('res:/white.dds');
    expect(convertedCloak(look, files)).toBeNull();
  });

  it('refuses another shader and a missing curve', () => {
    const other = overlay();
    other.additiveEffects[0].effectFilePath = 'res:/other.fx';
    expect(() => cloakLook(other)).toThrow('other.fx');
    const still = overlay();
    still.curveSet.bindings = [];
    expect(() => cloakLook(still)).toThrow('activationStrength');
  });
});

describe('cloakStarts', () => {
  it('is the bounding sphere, then up to eight damage locators spread over the hull', () => {
    const locators = Array.from({ length: 16 }, (_, i) => ({ position: [i, 0, 0] }));
    const starts = cloakStarts([1, 2, 3, 40], [{ name: 'damage', locators }]);
    expect(starts.slice(0, 4)).toEqual([1, 2, 3, 40]);
    expect(starts).toHaveLength(4 + 24);
    expect(starts[4 + 3]).toBe(2);
    expect(cloakStarts([0, 0, 0, 5], [])).toEqual([0, 0, 0, 5]);
    expect(cloakStarts(undefined, [])).toBeNull();
  });
});

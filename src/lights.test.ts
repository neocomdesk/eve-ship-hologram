import { describe, expect, it } from 'vitest';
import { LIGHT_VALUES, MAX_LIGHTS, packLights } from './lights.ts';
import type { Light } from './skin.ts';

const light = (x: number): Light => [x, 2, 3, 0.5, 7, 0.25, 0.75];

describe('packLights', () => {
  it('packs a place and a look for each light, following no bone', () => {
    expect([...packLights([light(1), light(4)])]).toEqual([
      1, 2, 3, 0.5, 7, 0.25, 0.75, 0, 4, 2, 3, 0.5, 7, 0.25, 0.75, 0,
    ]);
  });

  it('keeps as many as a ship may carry', () => {
    const many = Array.from({ length: MAX_LIGHTS + 3 }, (_, i) => light(i));
    expect(packLights(many)).toHaveLength(MAX_LIGHTS * LIGHT_VALUES);
  });
});

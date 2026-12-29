import { describe, expect, it } from 'vitest';
import { directedUv, hullEffects } from './hologramHullEffects.mjs';

const vertex = (x, binding = 0) => ({
  position: [x, 2, 3],
  normal: [0, 0, 1],
  uv: [0.5, 0.5],
  binding,
});

const area = (shader, extra = {}) => ({
  shader,
  index: 0,
  parameters: [{ name: 'BaseColor', value: [1, 2, 3, 1] }],
  textures: ['Layer1Map', 'Layer2Map', 'LayerMaskMap'].map((name) => ({
    name,
    resFilePath: `res:/${name}.dds`,
  })),
  ...extra,
});

const drawn = (areas, boneParts) =>
  hullEffects({
    areas,
    groups: [{ first: 0, length: 2 }],
    indices: [0, 1, 2, 3, 4, 5],
    vertices: [0, 1, 2, 3, 4, 5].map((i) => vertex(i, i < 3 ? 0 : 1)),
    boneParts,
    radius: 10,
  });

describe('hull additive areas', () => {
  it('projects a directional uv from the bind position over the bounding radius', () => {
    const directions = { DirectionU: [1, 0, 0, 2], DirectionV: [0, 1, 1, 1] };
    expect(directedUv([4, 2, 3], directions, 10)).toEqual([0.8, 0.5]);
  });

  it('keeps the mesh uv for the plain shader and lifts the layer off the hull', () => {
    const { layers, meshes } = drawn([area('fx/fxv5.fx')]);
    expect(layers).toHaveLength(1);
    expect(layers[0]).toMatchObject({ lifted: true, color: [1, 2, 3], count: 1 });
    expect(layers[0]).not.toHaveProperty('part');
    expect(meshes.get(layers[0].mesh).vertices[0].uv).toEqual([0.5, 0.5]);
  });

  it('splits an area by the bone part that carries each triangle', () => {
    const { layers, meshes } = drawn([area('fx/fxdirectionalv5.fx')], [0, 7]);
    expect(layers.map((layer) => layer.part)).toEqual([undefined, 7]);
    expect(meshes.get(layers[1].mesh)).toMatchObject({ indices: [0, 1, 2] });
    expect(meshes.get(layers[1].mesh).vertices[0].uv).toEqual([0.3, 0.2]);
  });

  it('reports a shader it has not ported instead of drawing it', () => {
    const { layers, skipped } = drawn([area('fx/other.fx')]);
    expect(layers).toEqual([]);
    expect(skipped).toEqual(['the shader fx/other.fx']);
  });
});

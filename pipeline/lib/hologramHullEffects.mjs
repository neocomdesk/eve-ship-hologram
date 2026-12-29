import { effectEntry, effectTextures } from './hologramEffectEntry.mjs';
import { fxLayer, SHADERS } from './hologramEffectLayers.mjs';
import { IDENTITY } from './hologramEffects.mjs';

const FX_AREAS = SHADERS.replace('specialfx/', 'spaceobject/v5/fx/');
const PLAIN_FX = 'fx/fxv5.fx';
const DIRECTIONAL_FX = 'fx/fxdirectionalv5.fx';
const NO_VALUE = [0, 0, 0, 0];
const DIRECTIONS = { DirectionU: [1, 0, 0, 1], DirectionV: [0, 1, 0, 1] };

export function directedUv(position, { DirectionU: u, DirectionV: v }, radius) {
  return [u, v].map(
    (axis) =>
      (position.reduce((sum, value, i) => sum + value * axis[i], 0) * axis[3]) / radius
  );
}

const effectOf = (area) => ({
  effectFilePath: `${FX_AREAS}${area.shader.split('/').at(-1)}`,
  constParameters: (area.parameters ?? []).map(({ name, value }) => ({
    name,
    value: value ?? NO_VALUE,
  })),
  resources: (area.textures ?? []).map(({ name, resFilePath }) => ({
    name,
    resourcePath: resFilePath,
  })),
});

const partOf = (vertex, boneParts) => boneParts?.[vertex.binding] ?? 0;

export function hullEffects({ areas, groups, indices, vertices, boneParts, radius }) {
  const meshes = new Map();
  const layers = [];
  const skipped = new Set();
  for (const area of areas) {
    if (area.shader !== PLAIN_FX && area.shader !== DIRECTIONAL_FX) {
      skipped.add(`the shader ${area.shader}`);
      continue;
    }
    let layer;
    try {
      layer = fxLayer({}, effectOf(area), true);
    } catch (error) {
      skipped.add(error.message);
      continue;
    }
    const directions =
      area.shader === DIRECTIONAL_FX
        ? {
            ...DIRECTIONS,
            ...Object.fromEntries(
              effectOf(area).constParameters.map(({ name, value }) => [name, value])
            ),
          }
        : null;
    const taken = new Map();
    for (const { first, length } of groups.slice(
      area.index ?? 0,
      (area.index ?? 0) + (area.count ?? 1)
    ))
      for (let t = first; t < first + length; t++) {
        const corners = [0, 1, 2].map((i) => indices[t * 3 + i]);
        const part = partOf(vertices[corners[0]], boneParts);
        if (!taken.has(part)) taken.set(part, []);
        taken.get(part).push(...corners);
      }
    for (const [part, corners] of taken) {
      const key = `#hull ${area.index ?? 0} ${area.count ?? 1} ${part} ${JSON.stringify(directions && [directions.DirectionU, directions.DirectionV])}`;
      if (!meshes.has(key)) {
        const kept = [...new Set(corners)];
        const at = new Map(kept.map((vertex, i) => [vertex, i]));
        meshes.set(key, {
          vertices: kept.map((i) => {
            const { position, normal, uv } = vertices[i];
            return {
              position,
              normal,
              uv: directions ? directedUv(position, directions, radius) : uv,
            };
          }),
          indices: corners.map((vertex) => at.get(vertex)),
          groups: [[0, corners.length / 3]],
        });
      }
      layers.push({
        ...layer,
        first: 0,
        count: 1,
        mesh: key,
        facing: 0,
        frame: IDENTITY,
        lifted: true,
        ...(part > 0 ? { part } : {}),
      });
    }
  }
  return { layers, meshes, skipped: [...skipped] };
}

export const hullEffectTextures = (picks) =>
  effectTextures(Object.values(picks).map(({ layers }) => ({ layers })));

export function hullEffectEntry({ layers, meshes, centre, size }, files) {
  const { entry, lost } = effectEntry({ layers, flares: [] }, meshes, files, centre, size);
  return { lost, sets: [{ group: 'hull', ...entry }] };
}

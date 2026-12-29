import { detailedMesh, groupsOf, hullFrame, indicesOf } from './boosters.mjs';
import { partKey } from './lib/hologramSkins.mjs';

const SKINNED_SHADER = /\/quad(v5|sailsv5|oilv5)\.fx$/;

export const skinnedDecalAreas = (hull) =>
  (hull.decalAreas ?? []).filter((area) => SKINNED_SHADER.test(area.shader ?? ''));

export const hullAreasOf = (hull) => [
  ...skinnedDecalAreas(hull),
  ...(hull.opaqueAreas ?? []),
  ...(hull.transparentAreas ?? []),
];

export function readAreas(hull) {
  const decals = new Set(skinnedDecalAreas(hull));
  return [...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? []), ...decals].map(
    (area) => {
      const { index = 0, count = 1, textures } = area;
      const normalMap = textures?.find(({ name }) => name === 'NormalMap')?.resFilePath;
      if (normalMap === undefined) throw new Error('A part has no normal map');
      const materialMap = textures.find(({ name }) => name === 'MaterialMap')?.resFilePath;
      return { index, count, normalMap, materialMap, textures, decal: decals.has(area) };
    }
  );
}

export function readMesh(file, hull) {
  const mesh = detailedMesh(file.get('Meshes'));
  const indices = indicesOf(mesh);
  const areas = readAreas(hull);
  const parts = new Map();
  groupsOf(mesh).forEach(({ first, length }, i) => {
    const covers = ({ index, count }) => i >= index && i < index + count;
    const area = areas.findLast((one) => !one.decal && covers(one)) ?? areas.findLast(covers);
    if (area === undefined) return;
    const name = partKey(area);
    const part = parts.get(name) ?? [];
    for (let t = first; t < first + length; t++)
      part.push([indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]);
    parts.set(name, part);
  });
  const { centre, size } = hullFrame(hull);
  return {
    centre,
    size,
    vertices: mesh
      .get('PrimaryVertexData')
      .get('Vertices')
      .map((vertex) => ({
        position: vertex.get('Position'),
        normal: vertex.get('Normal') ?? unpackNormal(vertex.get('Tangent')),
        uv: vertex.get('TextureCoordinates0'),
      })),
    parts,
  };
}

const angled = (packed) => packed.map((value) => (value * 2 - 1) * Math.PI);

export function unpackFrame(packed) {
  const angles = angled(packed);
  return {
    tangent: direction(angles[0], angles[1]),
    binormal: direction(angles[2], angles[3]),
  };
}

export function unpackNormal(packed) {
  const angles = angled(packed);
  const [ax, ay, az] = direction(angles[0], angles[1]);
  const [bx, by, bz] = direction(angles[2], angles[3]);
  const side = Math.min(angles[1], angles[3]) < 0 ? -1 : 1;
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx].map((value) => value * side);
}

function direction(around, down) {
  const out = Math.abs(Math.sin(down));
  return [Math.cos(around) * out, Math.sin(around) * out, Math.cos(down)];
}

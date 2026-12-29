import { MESH_AREAS } from './hologramEffectFile.mjs';
import { everLit, layerPulse } from './hologramPulses.mjs';
import { round4 } from './hologramSkins.mjs';

export const SHADERS = 'res:/graphics/effect/managed/space/specialfx/';

const UBER = `${SHADERS}ubershader.fx`;

export const INSTANCED = `${SHADERS}ubershaderinstanced.fx`;

const TWO_SIDED = `${SHADERS}ubershadertwosided.fx`;

const PLAIN = `${SHADERS}texturecolor.fx`;

const WHITE = 'res:/texture/global/white.dds';

const EVEN_LIGHT = [0, 1, 0];

const THIRD_MAP_LEVEL = 0.5;

export const hidden = (node) =>
  node.display === false || (typeof node.display === 'number' && !(node.display > 0));

const UBER_DEFAULTS = {
  DiffuseColor: [0.8, 0.8, 0.8, 1],
  FresnelFactors: [1, 1, 0, 0],
  TextureScroll1: [0, 0, 0, 0],
  TextureScroll2: [0, 0, 0, 0],
  MaskScroll: [0, 0, 0, 0],
  TextureTransform1: [0, 0, 1, 1],
  TextureTransform2: [0, 0, 1, 1],
  MaskTransform: [0, 0, 1, 1],
};

export const DRAWN_OPTIONS = {
  VARIATION: ['REGULAR'],
  COLOR_TYPE: ['DEFAULT'],
  UBER_DEPTH: ['UBER_DEPTH_OFF', 'UBER_DEPTH_ON'],
  DIFFUSE_MAP_COUNT: ['ONE', 'TWO', 'THREE'],
  MASK_TEXTURE_SAMPLING: ['WRAP', 'CLAMP'],
  MASK_TRANSFORM: ['OFF', 'ON'],
  BINDLESS: ['OFF', 'ON'],
  BINDLESS_RENDERING: ['BINDLESS_RENDERING_DISABLED'],
  V5_DEBUG: ['OFF'],
  SPACE_OBJECT_CLIPPING: ['SOC_DISABLED', 'SOC_ENABLED'],
};

export const LONE = 'Tr2FloatParameter';

export function valuesOf(effect, defaults) {
  const parameters = effect.parameters ?? [];
  if (parameters.some(({ unread }) => unread))
    throw new Error('a shader setting it could not read');
  const lone = ({ class: kind, value }) => (kind === LONE ? [value ?? 1, 0, 0, 0] : value);
  return {
    ...defaults,
    ...Object.fromEntries((effect.constParameters ?? []).map(({ name, value }) => [name, value])),
    ...Object.fromEntries(parameters.map((parameter) => [parameter.name, lone(parameter)])),
  };
}

const mapsOf = (effect) =>
  Object.fromEntries(
    (effect.resources ?? []).map(({ name, resourcePath }) => [name, resourcePath])
  );

export const tinted = ({ DiffuseColor, Brightness }) =>
  DiffuseColor.slice(0, 3).map((value) => value * Brightness[0]);

export const PLAIN_DEFAULTS = {
  DiffuseColor: [1, 1, 1, 1],
  Brightness: [1, 0, 0, 0],
  TextureScaling: [1, 1, 1, 1],
  TextureTranslation: [0, 0, 0, 0],
};

function plainLayer(area, effect) {
  const values = valuesOf(effect, PLAIN_DEFAULTS);
  const map = mapsOf(effect).DiffuseMap;
  if (!map) throw new Error('a layer that names no texture');
  const { TextureTranslation: at, TextureScaling: scale } = values;
  return {
    first: area.index ?? 0,
    count: area.count ?? 1,
    twoSided: false,
    clamp: false,
    maps: [map, WHITE],
    color: tinted(values),
    fresnel: EVEN_LIGHT,
    transforms: [
      [at[0], at[1], scale[0], scale[1]],
      UBER_DEFAULTS.TextureTransform2,
      UBER_DEFAULTS.MaskTransform,
    ],
    scrolls: [UBER_DEFAULTS.TextureScroll1, UBER_DEFAULTS.TextureScroll2, UBER_DEFAULTS.MaskScroll],
  };
}

const DEPTHS = {
  [UBER]: { metres: 10, soft: (depth) => [depth, 0, 0, 0.5] },
  [INSTANCED]: { metres: 1, soft: (depth) => [0, depth, depth, 0] },
};

function softOf(effect, options) {
  const read = options.UBER_DEPTH === 'UBER_DEPTH_ON' && DEPTHS[effect.effectFilePath];
  return read
    ? { soft: read.soft(valuesOf(effect, { Depth: [read.metres, 0, 0, 0] }).Depth[0]) }
    : {};
}

export function uberLayer(area, effect) {
  const options = Object.fromEntries(effect.options ?? []);
  for (const [option, value] of Object.entries(options)) {
    if (!DRAWN_OPTIONS[option]?.includes(value))
      throw new Error(`the shader option ${option}=${value}`);
  }
  const values = valuesOf(effect, UBER_DEFAULTS);
  const maps = mapsOf(effect);
  const twoSided = effect.effectFilePath === TWO_SIDED;
  const single = !twoSided && options.DIFFUSE_MAP_COUNT === 'ONE';
  const wanted = single ? ['DiffuseMap1', 'MaskMap'] : ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'];
  if (!wanted.every((name) => maps[name])) throw new Error('a layer that names no texture');
  const moved = !twoSided && options.MASK_TRANSFORM === 'ON';
  return {
    first: area.index ?? 0,
    count: area.count ?? 1,
    twoSided,
    clamp: twoSided || options.MASK_TEXTURE_SAMPLING === 'CLAMP',
    maps: wanted.map((name) => maps[name]),
    color: values.DiffuseColor.slice(0, 3).map(
      (value) => value * (options.DIFFUSE_MAP_COUNT === 'THREE' ? THIRD_MAP_LEVEL : 1)
    ),
    fresnel: values.FresnelFactors.slice(0, 3),
    transforms: [
      values.TextureTransform1,
      single ? UBER_DEFAULTS.TextureTransform2 : values.TextureTransform2,
      moved ? values.MaskTransform : UBER_DEFAULTS.MaskTransform,
    ],
    scrolls: [
      values.TextureScroll1,
      single ? UBER_DEFAULTS.TextureScroll2 : values.TextureScroll2,
      moved ? values.MaskScroll : UBER_DEFAULTS.MaskScroll,
    ],
    ...softOf(effect, options),
  };
}

const READ_AREAS = ['opaqueAreas', 'transparentAreas', 'additiveAreas'];

const OTHER_AREAS = MESH_AREAS.filter((list) => !READ_AREAS.includes(list));

export const ALPHA_MAP = '#alpha';

const QUADS = [
  'res:/graphics/effect/managed/space/spaceobject/v5/quad/quadv5.fx',
  'res:/graphics/effect/managed/space/spaceobject/v5/quad/unpacked_quadv5.fx',
];

const isBlack = (area) =>
  area.effect?.effectFilePath === PLAIN &&
  tinted(valuesOf(area.effect, PLAIN_DEFAULTS)).every((value) => value === 0);

const isQuad = (area) =>
  !area.reversed &&
  QUADS.includes(area.effect?.effectFilePath) &&
  Object.fromEntries(area.effect.options ?? []).SPACE_OBJECT_TRANSPARENCY === 'SOT_OPAQUE';

export function meshOpaques(mesh) {
  return (mesh.opaqueAreas ?? [])
    .filter((area) => !hidden(area) && isQuad(area))
    .map((area) => ({
      mesh: mesh.geometryResPath,
      first: area.index ?? 0,
      count: area.count ?? 1,
      textures: (area.effect.resources ?? [])
        .filter((resource) => resource?.name && resource.resourcePath)
        .map(({ name, resourcePath }) => ({ name, resFilePath: resourcePath })),
    }));
}

function solidLayer(area) {
  if (area.effect?.effectFilePath !== PLAIN) throw new Error("a mesh's opaqueAreas");
  const layer = plainLayer(area, area.effect);
  if (layer.color.some((value) => value !== 0)) throw new Error("a mesh's opaqueAreas");
  return { ...layer, solid: true };
}

function addedLayer(area) {
  const path = area.effect?.effectFilePath;
  if (path === PLAIN) return plainLayer(area, area.effect);
  if (path !== UBER && path !== TWO_SIDED) throw new Error(`the shader ${path}`);
  return uberLayer(area, area.effect);
}

function blendedLayer(area) {
  const path = area.effect?.effectFilePath;
  if (path !== PLAIN && path !== UBER) throw new Error(`the shader ${path}`);
  const layer = addedLayer(area);
  const plain = path === PLAIN;
  const values = valuesOf(area.effect, plain ? PLAIN_DEFAULTS : UBER_DEFAULTS);
  return {
    ...layer,
    twoSided: plain,
    alpha: values.DiffuseColor[3] * (plain ? values.Brightness[0] : 1),
    maps: layer.maps.map((map) => `${map}${ALPHA_MAP}`),
  };
}

export function meshLayers({ mesh = {}, pulse: beats }, skipped, mirrored) {
  if (hidden(mesh)) return [];
  if (beats?.fault) skipped.push(beats.fault);
  const other = OTHER_AREAS.find((list) => (mesh[list] ?? []).length > 0);
  if (other) skipped.push(`a mesh's ${other}`);
  const drawn = (areas, layerOf) =>
    areas.flatMap((area) => {
      if (hidden(area)) return [];
      try {
        const layer = layerOf(area);
        if (area.reversed && !mirrored) throw new Error('a mesh area drawn inside out');
        const pulse = beats?.times ? layerPulse(beats, area, layer.fresnel) : null;
        const unlit = layer.fresnel[1] === 0 && !(pulse && everLit(pulse));
        if (layer.alpha === undefined ? unlit : round4(layer.alpha) <= 0) return [];
        return [{ ...layer, mesh: mesh.geometryResPath, ...(pulse ? { pulse } : {}) }];
      } catch (error) {
        skipped.push(error.message);
        return [];
      }
    });
  return [
    ...drawn(
      (mesh.opaqueAreas ?? []).filter((area) => !isQuad(area)),
      solidLayer
    ),
    ...drawn(mesh.transparentAreas ?? [], blendedLayer),
    ...drawn(mesh.additiveAreas ?? [], addedLayer),
  ];
}

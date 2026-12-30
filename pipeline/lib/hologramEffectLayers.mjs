import { MESH_AREAS } from './hologramEffectFile.mjs';
import { everLit, layerPulse } from './hologramPulses.mjs';
import { round4 } from './hologramSkins.mjs';

export const SHADERS = 'res:/graphics/effect/managed/space/specialfx/';

const UBER = `${SHADERS}ubershader.fx`;

export const INSTANCED = `${SHADERS}ubershaderinstanced.fx`;

const TWO_SIDED = `${SHADERS}ubershadertwosided.fx`;

const PLAIN = `${SHADERS}texturecolor.fx`;

const FX = 'res:/graphics/effect/managed/space/spaceobject/v5/fx/fxv5.fx';

const FOUR_LAYERS = `${SHADERS}ubershader4layer.fx`;

export const UBER_QUAD = `${SHADERS}ubershaderquad.fx`;

export const QUAD_MESH = '#quad';

const GLASS = 'res:/graphics/effect/managed/space/spaceobject/v5/quad/quadglassv5.fx';

const DISTORTION = `${SHADERS}ubershaderdistortion.fx`;

const WHITE = 'res:/texture/global/white.dds';

export const MOTION = `${SHADERS}motionvectorramp.fx`;

const TWO_COLOR = `${SHADERS}twocolorflare.fx`;
const UBER_CUBE = `${SHADERS}ubershadercube.fx`;
const VOLUMES = [
  `${SHADERS}fx3dv5.fx`,
  'res:/graphics/effect/managed/space/spaceobject/v5/fx/fx3dv5.fx',
];
const HAZE = `${SHADERS}environment/childhazespherical.fx`;
const TRAFFIC = 'res:/graphics/effect/managed/space/spaceobject/fx/traffic/traffic.fx';

const TRAFFIC_DEFAULTS = {
  TextureProperties: [64, 3, 1, 1],
  SpriteSizes: [1, 1, 4, 0.5],
  SpriteProperties: [0.8, 0.02, 1000, 1],
  GlowColor1: [1, 1, 1, 1],
  GlowColor2: [1, 1, 1, 1],
  BoosterColor: [1, 1, 1, 1],
};

function trafficOf(area) {
  const { effect } = area;
  const values = valuesOf(effect, TRAFFIC_DEFAULTS);
  if (values.SpriteSizes.every((size) => !size)) return [];
  const [positions, map] = namedMaps(effect, ['PositionMap', 'TexMap']);
  return [
    {
      traffic: {
        positions,
        map,
        glow1: values.GlowColor1,
        glow2: values.GlowColor2,
        booster: values.BoosterColor,
        sizes: values.SpriteSizes,
        path: values.TextureProperties,
        sprite: values.SpriteProperties,
      },
    },
  ];
}

const EVEN_LIGHT = [0, 1, 0];

export const THIRD_MAP_LEVEL = 0.5;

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

const VECTOR = 'Tr2Vector4Parameter';

const UNSET_VECTOR = [1, 1, 1, 1];

export function valuesOf(effect, defaults) {
  const parameters = effect.parameters ?? [];
  if (parameters.some(({ unread }) => unread))
    throw new Error('a shader setting it could not read');
  const lone = ({ class: kind, value }) => {
    if (kind === LONE) return [value ?? 1, 0, 0, 0];
    return kind === VECTOR ? (value ?? UNSET_VECTOR) : value;
  };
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

function optionsOf(effect) {
  const options = Object.fromEntries(effect.options ?? []);
  for (const [option, value] of Object.entries(options)) {
    if (!DRAWN_OPTIONS[option]?.includes(value))
      throw new Error(`the shader option ${option}=${value}`);
  }
  return options;
}

const thirdOf = ({ third }, maps, { TextureTransform3 = [0, 0, 1, 1], TextureScroll3 = [0, 0, 0, 0] }) =>
  third && maps.DiffuseMap3
    ? { third: { map: maps.DiffuseMap3, from: TextureTransform3[1] + TextureScroll3[3], reach: TextureTransform3[3] } }
    : {};

export function uberLayer(area, effect) {
  const options = optionsOf(effect);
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
    ...(options.DIFFUSE_MAP_COUNT === 'THREE' ? thirdOf(effect, maps, values) : {}),
    ...softOf(effect, options),
  };
}

const READ_AREAS = ['opaqueAreas', 'transparentAreas', 'additiveAreas'];

const OTHER_AREAS = MESH_AREAS.filter(
  (list) => ![...READ_AREAS, 'distortionAreas'].includes(list)
);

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

const FX_DEFAULTS = {
  BaseColor: [1, 1, 1, 1],
  FresnelFactors: [1, 1, 0, 0],
  Layer1Transform: [1, 1, 0, 0],
  Layer2Transform: [1, 1, 0, 0],
  Layer1Scroll: [1, 1, 0, 0],
  Layer2Scroll: [1, 1, 0, 0],
};

const namedMaps = (effect, names) => {
  const maps = mapsOf(effect);
  if (!names.every((name) => maps[name])) throw new Error('a layer that names no texture');
  return names.map((name) => maps[name]);
};

const spanOf = (area) => ({ first: area.index ?? 0, count: area.count ?? 1 });

export function fxLayer(area, effect, twoSided) {
  optionsOf(effect);
  const values = valuesOf(effect, FX_DEFAULTS);
  const offsetFirst = ([x, y, z, w]) => [z, w, x, y];
  return {
    ...spanOf(area),
    twoSided,
    perVertex: false,
    clamp: false,
    maps: namedMaps(effect, ['Layer1Map', 'Layer2Map', 'LayerMaskMap']),
    color: values.BaseColor.slice(0, 3),
    fresnel: values.FresnelFactors.slice(0, 3),
    transforms: [
      offsetFirst(values.Layer1Transform),
      offsetFirst(values.Layer2Transform),
      UBER_DEFAULTS.MaskTransform,
    ],
    scrolls: [values.Layer1Scroll, values.Layer2Scroll, UBER_DEFAULTS.MaskScroll],
    later: true,
  };
}

const HALF_DEFAULTS = {
  DiffuseColor: [0.8, 0.8, 0.8, 1],
  FresnelFactors: [1, 1, 0, 0],
};

function halfLayer(area, effect, [mask, one, two], at) {
  const values = valuesOf(effect, {
    [`DiffuseColor${at}`]: HALF_DEFAULTS.DiffuseColor,
    [`FresnelFactors${at}`]: HALF_DEFAULTS.FresnelFactors,
  });
  const scrolls = [at * 2 - 1, at * 2].map((i) => values[`TextureScroll${i}`] ?? [0, 0, 0, 0]);
  const transforms = [at * 2 - 1, at * 2].map((i) => values[`TextureTransform${i}`] ?? [0, 0, 1, 1]);
  const color = values[`DiffuseColor${at}`];
  return {
    layer: {
      ...spanOf(area),
      twoSided: false,
      perVertex: true,
      clamp: false,
      maps: namedMaps(effect, [one, two, mask]),
      color: color.slice(0, 3),
      fresnel: values[`FresnelFactors${at}`].slice(0, 3),
      transforms: [...transforms, UBER_DEFAULTS.MaskTransform],
      scrolls: [...scrolls, UBER_DEFAULTS.MaskScroll],
      later: true,
    },
    alpha: color[3],
  };
}

function halves(area) {
  optionsOf(area.effect);
  return [
    halfLayer(area, area.effect, ['MaskMap1', 'DiffuseMap1', 'DiffuseMap2'], 1),
    halfLayer(area, area.effect, ['MaskMap2', 'DiffuseMap3', 'DiffuseMap4'], 2),
  ];
}

const asAlpha = (maps) => maps.map((map) => `${map}${ALPHA_MAP}`);

function blendedHalves(area) {
  const [first, second] = halves(area);
  const { maps, color, fresnel, transforms, scrolls } = second.layer;
  return {
    ...first.layer,
    alpha: first.alpha,
    maps: asAlpha(first.layer.maps),
    second: { alpha: second.alpha, maps: asAlpha(maps), color, fresnel, transforms, scrolls },
  };
}

function unlitPhong(area) {
  const { effect } = area;
  const options = Object.fromEntries(effect.options ?? []);
  if (options.VARIATION !== 'PHONG') return null;
  if (
    valuesOf(effect, UBER_DEFAULTS)
      .DiffuseColor.slice(0, 3)
      .some((value) => value !== 0)
  )
    return null;
  return {
    ...effect,
    options: Object.entries({ ...options, VARIATION: 'REGULAR' }),
  };
}

export function quadLayer(effect, color, brightness) {
  optionsOf(effect);
  const values = valuesOf(effect, {
    ...UBER_DEFAULTS,
    FresnelFactors: HALF_DEFAULTS.FresnelFactors,
  });
  const [, strength, inner] = values.FresnelFactors;
  if (strength < 0 || inner !== 0) throw new Error('a quad with fresnel factors it does not draw');
  return {
    mesh: QUAD_MESH,
    first: 0,
    count: 1,
    twoSided: false,
    perVertex: false,
    clamp: false,
    maps: asAlpha(namedMaps(effect, ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'])),
    color: color.slice(0, 3),
    alpha: color[3],
    fresnel: [0, strength * brightness, 0],
    transforms: [values.TextureTransform1, values.TextureTransform2, UBER_DEFAULTS.MaskTransform],
    scrolls: [values.TextureScroll1, values.TextureScroll2, UBER_DEFAULTS.MaskScroll],
    later: true,
  };
}

export const quadMesh = () => ({
  vertices: [
    [-0.5, -0.5, 0, 0],
    [0.5, -0.5, 1, 0],
    [0.5, 0.5, 1, 1],
    [-0.5, 0.5, 0, 1],
  ].map(([x, y, u, v]) => ({ position: [x, y, 0], normal: [0, 0, -1], uv: [u, v] })),
  indices: [0, 2, 1, 0, 3, 2],
  groups: [[0, 2]],
});

const SLOTS = [1, 2, 3, 4];

const GLASS_DEFAULTS = {
  GeneralGlowColor: [1, 1, 1, 1],
  ...Object.fromEntries(
    SLOTS.flatMap((slot) => [
      [`Mtl${slot}DiffuseColor`, [1, 1, 1, 1]],
      [`Mtl${slot}FresnelColor`, [1, 1, 1, 1]],
      [`Mtl${slot}Gloss`, [0.4, 1, 1, 1]],
    ])
  ),
};

function glassLayer(area, effect, added) {
  if (
    !added &&
    Object.fromEntries(effect.options ?? []).SPACE_OBJECT_TRANSPARENCY !== 'SOT_TRANSPARENT'
  )
    throw new Error(`the shader ${GLASS} outside a transparent area`);
  const values = valuesOf(effect, GLASS_DEFAULTS);
  const slotted = (name, size) =>
    SLOTS.flatMap((slot) => values[`Mtl${slot}${name}`].slice(0, size));
  return {
    ...spanOf(area),
    twoSided: false,
    perVertex: false,
    clamp: false,
    maps: namedMaps(effect, ['NormalMap', 'MaterialMap', 'PaintMaskMap']),
    color: [1, 1, 1],
    ...(added ? { shaded: true } : { alpha: 1 }),
    fresnel: EVEN_LIGHT,
    transforms: [
      UBER_DEFAULTS.TextureTransform1,
      UBER_DEFAULTS.TextureTransform2,
      UBER_DEFAULTS.MaskTransform,
    ],
    scrolls: [UBER_DEFAULTS.TextureScroll1, UBER_DEFAULTS.TextureScroll2, UBER_DEFAULTS.MaskScroll],
    glass: {
      maps: namedMaps(effect, ['RoughnessMap', 'GlowMap']),
      diffuse: slotted('DiffuseColor', 3),
      fresnel: slotted('FresnelColor', 3),
      gloss: slotted('Gloss', 1),
      glow: values.GeneralGlowColor.slice(0, 3),
    },
    later: true,
  };
}

const MOTION_OPTIONS = {
  INTERPOLATION: ['INTERPOLATION_ENABLED', 'INTERPOLATION_DISABLED'],
  DIFFUSE_MAP_COUNT: ['ZERO', 'ONE', 'TWO'],
  COLORMAP: ['COLORMAP_RAMP', 'COLORMAP_TEXTURE'],
  MASK: ['MASK_DISABLED', 'MASK_ENABLED'],
  TEXTURE_TRANSFORM: ['TRANSFORM_DISABLED'],
  SPACE_OBJECT_CLIPPING: DRAWN_OPTIONS.SPACE_OBJECT_CLIPPING,
  V5_DEBUG: DRAWN_OPTIONS.V5_DEBUG,
};

const MOTION_DEFAULTS = {
  AtlasInfo: [6, 6, 10, 1],
  Colors: [0, 1, 1, 0.01],
  FresnelFactors: [1, 1, 0, 0],
  CurrentTime: [0, 0, 0, 0],
  TextureScroll1: [0, 0, 0, 0],
  TextureScroll2: [0, 0, 0, 0],
  TextureTransform1: [0, 0, 1, 1],
  TextureTransform2: [0, 0, 1, 1],
};

function motionLayer(area, effect, blended) {
  const options = {
    INTERPOLATION: 'INTERPOLATION_ENABLED',
    DIFFUSE_MAP_COUNT: 'ZERO',
    COLORMAP: 'COLORMAP_RAMP',
    MASK: 'MASK_DISABLED',
    ...Object.fromEntries(effect.options ?? []),
  };
  for (const [option, value] of Object.entries(options))
    if (!MOTION_OPTIONS[option]?.includes(value))
      throw new Error(`the shader option ${option}=${value}`);
  const values = valuesOf(effect, MOTION_DEFAULTS);
  const interpolate = options.INTERPOLATION === 'INTERPOLATION_ENABLED';
  const ramp = options.COLORMAP === 'COLORMAP_RAMP';
  const diffuse = MOTION_OPTIONS.DIFFUSE_MAP_COUNT.indexOf(options.DIFFUSE_MAP_COUNT);
  const flows = interpolate && values.Colors[3] > 0;
  const named = (wanted, name) => (wanted ? namedMaps(effect, [name])[0] : WHITE);
  const loopOf = (name) => (effect.parameters ?? []).find((one) => one.name === name)?.loop;
  const [clock, flash] = [loopOf('CurrentTime'), loopOf('FresnelFactors')];
  return {
    ...spanOf(area),
    twoSided: !blended,
    perVertex: false,
    clamp: false,
    maps: asAlpha([
      named(diffuse > 0, 'DiffuseMap1'),
      named(diffuse > 1, 'DiffuseMap2'),
      named(options.MASK === 'MASK_ENABLED', 'MaskMap'),
    ]),
    color: [1, 1, 1],
    ...(blended ? { alpha: 1 } : {}),
    fresnel: values.FresnelFactors.slice(0, 3),
    transforms: [values.TextureTransform1, values.TextureTransform2, UBER_DEFAULTS.MaskTransform],
    scrolls: [values.TextureScroll1, values.TextureScroll2, UBER_DEFAULTS.MaskScroll],
    motion: {
      maps: asAlpha([
        namedMaps(effect, ['TextureMap'])[0],
        named(ramp, 'ColorRampMap'),
        named(flows, 'GradientMap'),
      ]),
      atlas: values.AtlasInfo.slice(0, 4),
      colors: [...values.Colors.slice(0, 3), flows ? values.Colors[3] : 0],
      time: values.CurrentTime[0],
      interpolate: interpolate ? 1 : 0,
      ramp: ramp ? 1 : 0,
      ...(clock ? { clock } : {}),
      ...(flash ? { flash } : {}),
    },
    later: true,
    shaded: true,
  };
}

const TWO_COLOR_DEFAULTS = { ColorInner: [1, 1, 1, 1], ColorOutter: [1, 1, 1, 1] };

function twoColorLayer(area, effect) {
  const values = valuesOf(effect, TWO_COLOR_DEFAULTS);
  return {
    ...spanOf(area),
    twoSided: true,
    perVertex: false,
    clamp: false,
    maps: asAlpha([WHITE, WHITE, WHITE]),
    color: [1, 1, 1],
    fresnel: EVEN_LIGHT,
    transforms: [
      UBER_DEFAULTS.TextureTransform1,
      UBER_DEFAULTS.TextureTransform2,
      UBER_DEFAULTS.MaskTransform,
    ],
    scrolls: [UBER_DEFAULTS.TextureScroll1, UBER_DEFAULTS.TextureScroll2, UBER_DEFAULTS.MaskScroll],
    twoColor: [...values.ColorInner, ...values.ColorOutter],
    later: true,
    shaded: true,
  };
}

export const CUBE_FACE = '#cube';
export const VOLUME_MAP = '#volume';

const CUBE_DEFAULTS = { ...UBER_DEFAULTS, ScaleAlongNormal: [0, 0, 0, 0] };

function cubeLayer(area, effect, blended) {
  optionsOf(effect);
  const values = valuesOf(effect, CUBE_DEFAULTS);
  const [cube] = namedMaps(effect, ['MainCubeMap']);
  return {
    ...spanOf(area),
    twoSided: false,
    perVertex: false,
    clamp: false,
    maps: asAlpha(namedMaps(effect, ['DiffuseMap1', 'DiffuseMap2', 'MaskMap'])),
    color: values.DiffuseColor.slice(0, 3),
    ...(blended ? { alpha: values.DiffuseColor[3] } : {}),
    fresnel: EVEN_LIGHT,
    transforms: [values.TextureTransform1, values.TextureTransform2, UBER_DEFAULTS.MaskTransform],
    scrolls: [values.TextureScroll1, values.TextureScroll2, UBER_DEFAULTS.MaskScroll],
    cube: {
      maps: Array.from({ length: CUBE_FACES }, (_, face) => `${cube}${CUBE_FACE}${face}`),
      warp: values.ScaleAlongNormal.slice(0, 3),
    },
    later: true,
  };
}

const CUBE_FACES = 6;

const VOLUME_OPTIONS = {
  LAYER_SCALE: ['NO_SCALE'],
  ALWAYS_ON: ['ALWAYS_VISIBLE', 'ACTIVATION_SCALED'],
  MASK_TYPE: ['UV_MASK_TYPE', 'VERTEX_POSITION_MASK_TYPE'],
  SPACE_OBJECT_CLIPPING: DRAWN_OPTIONS.SPACE_OBJECT_CLIPPING,
  V5_DEBUG: DRAWN_OPTIONS.V5_DEBUG,
};

const VOLUME_DEFAULTS = {
  Layer1Transform: [1, 1, 0, 0],
  Layer2Transform: [1, 1, 0, 0],
  Layer3Transform: [1, 1, 0, 0],
  Layer1Scroll: [1, 1, 0, 0],
  Layer2Scroll: [1, 1, 0, 0],
  Layer3Scroll: [1, 1, 0, 0],
  Layer3Center: [0, 0, 0, 0],
  BaseColor: [1, 1, 1, 1],
  FxColor: [0.6, 0.7, 1, 1],
  FresnelFactors: [1, 1, 0, 0],
};

function volumeLayer(area, effect) {
  const options = Object.fromEntries(effect.options ?? []);
  for (const [option, value] of Object.entries(options))
    if (!VOLUME_OPTIONS[option]?.includes(value))
      throw new Error(`the shader option ${option}=${value}`);
  const values = valuesOf(effect, VOLUME_DEFAULTS);
  const [volume, mask] = namedMaps(effect, ['LayerAllMap', 'LayerMaskMap']);
  const layers = [1, 2, 3];
  return {
    ...spanOf(area),
    twoSided: false,
    perVertex: false,
    clamp: false,
    maps: asAlpha([WHITE, WHITE, mask]),
    color: [1, 1, 1],
    fresnel: values.FresnelFactors.slice(0, 3),
    transforms: layers.map((at) => values[`Layer${at}Transform`]),
    scrolls: [UBER_DEFAULTS.TextureScroll1, UBER_DEFAULTS.TextureScroll2, UBER_DEFAULTS.MaskScroll],
    volume: {
      maps: [`${volume}${VOLUME_MAP}`],
      tint: [...values.BaseColor, ...values.FxColor],
      scrolls: layers.flatMap((at) => values[`Layer${at}Scroll`]),
      center: options.MASK_TYPE === 'UV_MASK_TYPE' ? [] : values.Layer3Center.slice(0, 3),
    },
    later: true,
  };
}

const HAZE_DEFAULTS = {
  HazeColor: [1, 1, 1, 1],
  EdgeColor: [1, 1, 1, 1],
  HazeData: [5, 1, 0.5, 0.333],
};

function hazeLayer(area, effect, blended) {
  const values = valuesOf(effect, HAZE_DEFAULTS);
  const one = Object.fromEntries(effect.options ?? []).COLOR_COUNT === 'ONE';
  const [falloff, strength, , edge] = values.HazeData;
  if (!(strength > 0)) return [];
  return [
    {
      ...spanOf(area),
      twoSided: false,
      perVertex: false,
      clamp: false,
      maps: asAlpha([WHITE, WHITE, WHITE]),
      color: [1, 1, 1],
      fresnel: EVEN_LIGHT,
      transforms: [
        UBER_DEFAULTS.TextureTransform1,
        UBER_DEFAULTS.TextureTransform2,
        UBER_DEFAULTS.MaskTransform,
      ],
      scrolls: [
        UBER_DEFAULTS.TextureScroll1,
        UBER_DEFAULTS.TextureScroll2,
        UBER_DEFAULTS.MaskScroll,
      ],
      haze: [
        ...values.HazeColor,
        ...(one ? values.HazeColor : values.EdgeColor),
        Math.max(falloff, 0.01),
        strength,
        Math.max(edge, 0.01),
      ],
      ...(blended ? { alpha: 1 } : {}),
      later: true,
      shaded: true,
    },
  ];
}

function addedLayers(area) {
  const path = area.effect?.effectFilePath;
  if (path === MOTION) return [motionLayer(area, area.effect, false)];
  if (path === TWO_COLOR) return [twoColorLayer(area, area.effect)];
  if (path === HAZE) return hazeLayer(area, area.effect, false);
  if (path === TRAFFIC) return trafficOf(area);
  if (path === UBER_CUBE) return [cubeLayer(area, area.effect, false)];
  if (VOLUMES.includes(path)) return [volumeLayer(area, area.effect)];
  if (path === GLASS) return [glassLayer(area, area.effect, true)];
  if (path === FX) return [fxLayer(area, area.effect, true)];
  if (path === FOUR_LAYERS) return halves(area).map((half) => half.layer);
  return [addedLayer(area)];
}

function addedLayer(area) {
  const path = area.effect?.effectFilePath;
  if (path === PLAIN) return plainLayer(area, area.effect);
  if (path !== UBER && path !== TWO_SIDED) throw new Error(`the shader ${path}`);
  return uberLayer(area, area.effect);
}

function blendedLayer(area) {
  const path = area.effect?.effectFilePath;
  if (path === MOTION) return [motionLayer(area, area.effect, true)];
  if (path === HAZE) return hazeLayer(area, area.effect, true);
  if (path === UBER_CUBE) return [cubeLayer(area, area.effect, true)];
  if (path === FX) return [fxLayer(area, area.effect, false)];
  if (path === FOUR_LAYERS) return [blendedHalves(area)];
  if (path === GLASS) return [glassLayer(area, area.effect)];
  if (path !== PLAIN && path !== UBER) throw new Error(`the shader ${path}`);
  const phong = path === UBER ? unlitPhong(area) : null;
  const layer = addedLayer(phong ? { ...area, effect: phong } : area);
  const plain = path === PLAIN;
  const values = valuesOf(area.effect, plain ? PLAIN_DEFAULTS : UBER_DEFAULTS);
  return [
    {
      ...layer,
      twoSided: plain,
      alpha: values.DiffuseColor[3] * (plain ? values.Brightness[0] : 1),
      maps: asAlpha(layer.maps),
      ...(phong ? { later: true } : {}),
    },
  ];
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
        const inside = area.reversed && !mirrored ? { inside: true, later: true } : {};
        const layers = layerOf(area).map((layer) => ({ ...layer, ...inside }));
        return layers.flatMap((layer) => {
          if (layer.traffic) {
            const instances = mesh.instanceGeometryResPath;
            return instances ? [{ traffic: { ...layer.traffic, instances } }] : [];
          }
          const pulse = beats?.times ? layerPulse(beats, area, layer.fresnel) : null;
          const placed = { ...layer, mesh: mesh.geometryResPath, ...(pulse ? { pulse } : {}) };
          if (layer.motion) {
            const dark = layer.fresnel[1] === 0 && !layer.motion.flash;
            return layer.alpha !== undefined && dark ? [] : [placed];
          }
          const unlit = layer.fresnel[1] === 0 && !(pulse && everLit(pulse));
          const faint = Math.max(layer.alpha ?? 0, layer.second?.alpha ?? 0);
          if (layer.alpha === undefined ? unlit : round4(faint) <= 0) return [];
          return [placed];
        });
      } catch (error) {
        skipped.push(error.message);
        return [];
      }
    });
  return [
    ...drawn(
      (mesh.opaqueAreas ?? []).filter((area) => !isQuad(area)),
      (area) => [solidLayer(area)]
    ),
    ...drawn(mesh.transparentAreas ?? [], blendedLayer),
    ...drawn(mesh.additiveAreas ?? [], addedLayers),
  ];
}

const DISTORTION_DEFAULTS = {
  DistortionFactors: [1, 1, 10000, 1],
  FresnelFactors: [1, 1, 0, 0],
  TextureScroll1: [0, 0, 0, 0],
  TextureScroll2: [0, 0, 0, 0],
  TextureTransform1: [0, 0, 1, 1],
  TextureTransform2: [0, 0, 1, 1],
};

function distortionLayer(area) {
  const { effect } = area;
  if (effect?.effectFilePath !== DISTORTION)
    throw new Error(`the shader ${effect?.effectFilePath} in a distortion area`);
  optionsOf(effect);
  const values = valuesOf(effect, DISTORTION_DEFAULTS);
  return {
    ...spanOf(area),
    maps: namedMaps(effect, ['NormalMap1', 'MaskMap']),
    factors: values.DistortionFactors,
    fresnel: values.FresnelFactors.slice(0, 3),
    transforms: [values.TextureTransform1, values.TextureTransform2],
    scrolls: [values.TextureScroll1, values.TextureScroll2],
    later: true,
  };
}

export function meshDistortion({ mesh = {} }, skipped, mirrored) {
  if (hidden(mesh)) return [];
  return (mesh.distortionAreas ?? []).flatMap((area) => {
    if (hidden(area)) return [];
    try {
      const layer = distortionLayer(area);
      if (area.reversed && !mirrored) throw new Error('a mesh area drawn inside out');
      const still = layer.factors[0] === 0 || layer.fresnel[1] === 0;
      return still ? [] : [{ ...layer, mesh: mesh.geometryResPath }];
    } catch (error) {
      skipped.push(error.message);
      return [];
    }
  });
}

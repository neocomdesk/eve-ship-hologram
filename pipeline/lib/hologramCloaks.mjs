import { VOLUME_MAP } from './hologramEffectLayers.mjs';
import { round4 } from './hologramSkins.mjs';
import { four } from './hologramWeapons.mjs';

const TRANSITION = 'cloak/fxtransitionv5.fx';
const SHIMMER = 'cloak/fxcloakv5.fx';
const BEND = 'cloak/fxcloakdistortionv5.fx';
const MOST_STARTS = 8;
const STRAIGHT = 1;

export const CLOAKS = {
  cloak: 'res:/fisfx/cloaking/cloaking.black',
  cloakPrototype: 'res:/fisfx/cloaking/cloaking_triangle.black',
  cloakCovert: 'res:/fisfx/cloaking/cloaking_pentagon.black',
};

const value4 = (row) => row.map(round4);

const read = (effect, shader) => {
  if (!effect?.effectFilePath?.toLowerCase().endsWith(shader))
    throw new Error(`the shader ${effect?.effectFilePath}`);
  const values = new Map(
    [...(effect.constParameters ?? []), ...(effect.parameters ?? [])].map(({ name, value }) => [
      name,
      value,
    ])
  );
  const files = new Map(
    (effect.resources ?? []).map(({ name, resourcePath }) => [name, resourcePath.toLowerCase()])
  );
  return {
    value: (name) => four(values.get(name)),
    map: (name) => {
      if (!files.has(name)) throw new Error(`it names no ${name}`);
      return files.get(name);
    },
  };
};

function keysOf(curveSet, attribute, target) {
  const binding = (curveSet?.bindings ?? []).find(
    ({ destinationAttribute, destinationObject }) =>
      destinationAttribute === attribute && (!target || destinationObject?.name === target)
  );
  const keys = binding?.sourceObject?.keys ?? [];
  if (keys.length < 2 || keys.some(({ interpolation }) => interpolation !== STRAIGHT))
    throw new Error(`its curve of ${attribute} is not read`);
  return keys.map(({ time, value }) => [round4(time), round4(value)]);
}

export function cloakLook({ transparentEffects, additiveEffects, distortionEffects, curveSet }) {
  const bend = read(distortionEffects?.[0], BEND);
  const crossings = (transparentEffects ?? []).map((effect) => read(effect, TRANSITION));
  const shimmers = (additiveEffects ?? []).map((effect) => read(effect, SHIMMER));
  if (crossings.length === 0 || shimmers.length === 0) throw new Error('it lacks its layers');
  const lit = keysOf(curveSet, 'activationStrength');
  return {
    length: lit.at(-1)[0],
    hidden: keysOf(curveSet, 'clipSphereFactor'),
    lit,
    bent: keysOf(curveSet, 'value.x', 'DistortionFactors'),
    noise: `${crossings[0].map('NoiseMap')}${VOLUME_MAP}`,
    crossings: crossings.map(({ value, map }) => ({
      color: value('FxColor'),
      noise: value('NoiseFactors'),
      map: map('GradientMap'),
    })),
    shimmers: shimmers.map(({ value, map }) => ({
      color: value('FxColor'),
      noise: value('NoiseFactors'),
      transform: value('Layer1Transform'),
      scroll: value('Layer1Scroll'),
      map: map('Layer1Map'),
    })),
    bend: {
      factors: value4(bend.value('DistortionFactors')),
      cells: value4(bend.value('HexFactors')),
      map: bend.map('DistortionMap'),
    },
  };
}

export const cloakMaps = ({ noise, crossings, shimmers, bend }) => [
  noise,
  ...crossings.map(({ map }) => map),
  ...shimmers.map(({ map }) => map),
  bend.map,
];

export function convertedCloak({ noise, crossings, shimmers, bend, ...look }, files) {
  const filed = (one) => ({ ...one, map: files.get(one.map) });
  const converted = {
    ...look,
    noise: files.get(noise),
    crossings: crossings.map(filed),
    shimmers: shimmers.map(filed),
    bend: filed(bend),
  };
  return cloakMaps(converted).includes(undefined) ? null : converted;
}

export function cloakStarts(boundingSphere, locatorSets) {
  if (!boundingSphere) return null;
  const spots = locatorSets
    .filter(({ name }) => name === 'damage')
    .flatMap(({ locators }) => locators)
    .flatMap(({ position }) => (position ? [position] : []));
  const step = Math.max(1, spots.length / MOST_STARTS);
  const picked = Array.from(
    { length: Math.min(spots.length, MOST_STARTS) },
    (_, i) => spots[Math.floor(i * step)]
  );
  return [...boundingSphere, ...picked.flat()].map(round4);
}

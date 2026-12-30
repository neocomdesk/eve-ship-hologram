import { EFFECT_CLASSES, PARTICLE_CLASSES } from './hologramEffectFile.mjs';
import { ALPHA_MAP, VOLUME_MAP } from './hologramEffectLayers.mjs';
import { curveValue } from './hologramEffects.mjs';
import { round4, round5 } from './hologramSkins.mjs';
import { attribute, bindingsOf, four, toolKind } from './hologramWeapons.mjs';
import { SHIELD_CONSTANTS, VOLUME_CONSTANTS } from '../../src/moduleShaderNames.ts';

const PROPULSION_GROUP = 46;
const DURATION = 73;
const ELLIPSOID_SHIELD = 1;
const VOLUME_SHADER = 'spaceobject/v5/fx/fx3dv5.fx';

const EFFECTS = new Map([
  [4, ['shieldBooster']],
  [4936, ['shieldBooster']],
  [5230, ['shieldHardener']],
  [13096, ['shieldHardener']],
  [7012, ['damageControl', 'damageControl']],
  [6484, ['damageControl', 'damageControl']],
  [12916, ['damageControl', 'vanguardControl']],
  [6732, ['commandBurst', 'burstArmor']],
  [6733, ['commandBurst', 'burstShield']],
  [6734, ['commandBurst', 'burstSkirmish']],
  [6735, ['commandBurst', 'burstInformation']],
  [6736, ['commandBurst', 'burstMining']],
  [607, ['cloak', 'cloak']],
  [5945, ['cloak', 'cloakPrototype']],
  [980, ['cloak', 'cloakCovert']],
  [6186, ['remoteRepair', 'remoteShield']],
  [6652, ['remoteRepair', 'remoteShield']],
  [6188, ['remoteRepair', 'remoteArmor']],
  [6651, ['remoteRepair', 'remoteArmor']],
  [6185, ['remoteRepair', 'remoteHull']],
  [6184, ['capacitor', 'capacitorTransfer']],
  [6187, ['capacitor', 'energyNeutralizer']],
  [6197, ['capacitor', 'energyNosferatu']],
  [39, ['electronicWarfare', 'warpDisruptor']],
  [5934, ['electronicWarfare', 'warpScrambler']],
  [6470, ['electronicWarfare', 'sensorBeam']],
  [6422, ['electronicWarfare', 'sensorDampener']],
  [6423, ['electronicWarfare', 'sensorBeam']],
  [6424, ['electronicWarfare', 'trackingDisruptor']],
  [6425, ['electronicWarfare', 'targetPainter']],
  [6427, ['remoteBooster', 'sensorBeam']],
  [6428, ['remoteBooster', 'trackingBeam']],
  [47, ['scanner', 'cargoScanner']],
  [46, ['scanner', 'shipScanner']],
  [1738, ['scanner', 'dataAnalyzer']],
  [6063, ['entosis', 'entosisLink']],
]);

const stretch = (name) => `res:/fisfx/module/${name}_st_t1a.black`;

export const SHIP_BEAMS = {
  remoteShield: stretch('shieldtransfer'),
  remoteArmor: stretch('remotearmorrepair'),
  remoteHull: stretch('remotehullrepair'),
  capacitorTransfer: stretch('energytransfer'),
  energyNeutralizer: stretch('energydestabilization'),
  energyNosferatu: stretch('energyvampire'),
  warpDisruptor: stretch('warpdisruptor'),
  warpScrambler: stretch('warpscrambler'),
  sensorBeam: stretch('sensorbooster'),
  sensorDampener: stretch('sensordampener'),
  trackingDisruptor: stretch('trackingdisruptor'),
  targetPainter: stretch('targetpaint'),
  trackingBeam: stretch('trackingboosttarget'),
  cargoScanner: stretch('cargoscan'),
  shipScanner: stretch('shipscan'),
  dataAnalyzer: stretch('surveyscan'),
  entosisLink: stretch('entosislink'),
};

export const OVERLAYS = {
  damageControl: 'res:/fisfx/module/invulnerability_ov_t1a.black',
  vanguardControl: 'res:/fisfx/module/vanguarddamagecontrolmodule_ov_t1a.black',
};

const sphere = (kind) => `res:/fisfx/module/warfarelinksphere_${kind}_rt_t1a.black`;

export const BURSTS = {
  burstArmor: sphere('armor'),
  burstShield: sphere('shield'),
  burstSkirmish: sphere('skirmish'),
  burstInformation: sphere('information'),
  burstMining: sphere('mining'),
};

export const BURST_CLASSES = {
  ...PARTICLE_CLASSES,
  EveEffectRoot2: {
    name: 'string',
    display: 'bool',
    boundingSphereCenter: 3,
    boundingSphereRadius: 'float',
    estimatedSize: 'float',
    duration: 'float',
    dynamicLOD: 'bool',
    secondaryLightingEmissiveColor: 4,
    secondaryLightingSphereRadius: 'float',
    scaling: 3,
    rotation: 4,
    translation: 3,
    effectChildren: 'list',
    curveSets: 'list',
    controllers: 'list',
    externalParameters: 'list',
    observers: 'list',
    lights: 'list',
  },
};

export function moduleIndex({ types, dogma }) {
  const kinds = {};
  const cycles = {};
  const looks = {};
  for (const [id, { groupID, published }] of types) {
    if (!published) continue;
    if (groupID === PROPULSION_GROUP) (kinds.propulsion ??= []).push(id);
    const run = (dogma.get(id)?.dogmaEffects ?? []).find(({ effectID }) => EFFECTS.has(effectID));
    const [kind, look] = EFFECTS.get(run?.effectID) ?? [toolKind({ types }, id)];
    if (!kind) continue;
    (kinds[kind] ??= []).push(id);
    const cycle = attribute(dogma, id, DURATION);
    if (cycle > 0) cycles[id] = round4(cycle / 1000);
    if (look) looks[id] = look;
  }
  for (const ids of Object.values(kinds)) ids.sort((a, b) => a - b);
  return { kinds, cycles, looks };
}

export const DAMAGE_CLASSES = {
  EveSOFDataRaceDamage: {
    armorImpactParameters: 'list',
    armorImpactTextures: 'list',
    shieldImpactParameters: 'list',
    shieldImpactTextures: 'list',
  },
  EveSOFDataTexture: { name: 'string', resFilePath: 'string' },
  EveSOFDataParameter: { name: 'string', value: 4 },
};

const channels = (path, picked) => path && `${path}${VOLUME_MAP}-${picked}`;

function part(parameters = [], textures = [], names, mapsOf) {
  const values = new Map(parameters.map(({ name, value }) => [name, value]));
  const files = new Map(
    textures.map(({ name, resFilePath }) => [name, resFilePath?.toLowerCase()])
  );
  const maps = mapsOf((name) => files.get(name));
  if (maps.includes(undefined) || names.some((name) => !values.has(name))) return null;
  return { constants: names.map((name) => four(values.get(name))), maps };
}

export const shieldLook = (damage) =>
  part(damage?.shieldImpactParameters, damage?.shieldImpactTextures, SHIELD_CONSTANTS, (map) => [
    channels(map('Layer3DMap'), 'xyw'),
    map('LayerRadMap'),
  ]);

export const OVERLAY_CLASSES = {
  ...EFFECT_CLASSES,
  EveMeshOverlayEffect: {
    name: 'string',
    display: 'bool',
    update: 'bool',
    opaqueEffects: 'list',
    decalEffects: 'list',
    transparentEffects: 'list',
    additiveEffects: 'list',
    distortionEffects: 'list',
    controllers: 'list',
    curveSet: 'object',
  },
};

const keyTimes = (curve) => [
  ...(curve?.keys ?? []).map(({ time }) => time),
  ...(curve?.inputs ?? []).flatMap(keyTimes),
];

const settled = (curve) => {
  if (curve?.class !== 'Tr2CurveScalarExpression') return curve;
  const times = [...new Set(keyTimes(curve))].sort((a, b) => a - b);
  return {
    class: 'Tr2CurveScalar',
    keys: times.map((time) => ({ time, value: curveValue(curve, time), interpolation: 1 })),
  };
};

export function overlayLook({ additiveEffects = [], curveSet }) {
  const loop = {
    bindings: (curveSet?.bindings ?? []).map((binding) => ({
      ...binding,
      sourceObject: settled(binding.sourceObject),
    })),
  };
  const drawn = additiveEffects.map((effect) => ({ effect }));
  const curves = bindingsOf(loop, drawn, VOLUME_CONSTANTS);
  const layers = additiveEffects.map((effect, i) => {
    if (!effect.effectFilePath?.toLowerCase().endsWith(VOLUME_SHADER))
      throw new Error(`the shader ${effect.effectFilePath}`);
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
      maps: [
        `${files.get('LayerAllMap')}${VOLUME_MAP}`,
        `${files.get('LayerMaskMap')}${ALPHA_MAP}`,
      ],
      constants: VOLUME_CONSTANTS.map((name) => four(values.get(name))),
      curves: curves.filter(({ at }) => at === i).map(({ at, ...curve }) => curve),
    };
  });
  const last = Math.max(
    0,
    ...(curveSet?.curves ?? []).flatMap((curve) => [
      ...keyTimes(curve),
      ...['r', 'g', 'b', 'a'].flatMap((channel) => keyTimes(curve[channel])),
    ])
  );
  return { length: round4(last), layers };
}

export function hullShape(hull, positions = []) {
  if (hull.impactEffectType !== ELLIPSOID_SHIELD || !hull.boundingSphere) return null;
  let centre = hull.shapeEllipsoidCenter;
  let radii = hull.shapeEllipsoidRadius;
  if (!(radii?.[0] > 0)) {
    if (positions.length === 0) return null;
    const least = [Infinity, Infinity, Infinity];
    const most = [-Infinity, -Infinity, -Infinity];
    for (const position of positions)
      for (let axis = 0; axis < 3; axis++) {
        least[axis] = Math.min(least[axis], position[axis]);
        most[axis] = Math.max(most[axis], position[axis]);
      }
    centre = least.map((value, axis) => (value + most[axis]) / 2);
    radii = least.map((value, axis) => (Math.sqrt(3) / 2) * (most[axis] - value));
  }
  return [...(centre ?? [0, 0, 0]), ...radii, hull.boundingSphere[3]].map(round4);
}

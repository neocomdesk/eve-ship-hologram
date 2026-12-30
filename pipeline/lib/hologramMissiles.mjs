import { ALPHA_MAP, VOLUME_MAP } from './hologramEffectLayers.mjs';
import { parseEffectParts, PARTICLE_CLASSES } from './hologramEffectFile.mjs';
import { attribute, four, toolKind } from './hologramWeapons.mjs';
import { round4, round5 } from './hologramSkins.mjs';

const CHARGE_GROUPS = [604, 605, 606, 609, 610];
const MAX_VELOCITY = 37;
const MISSILES = {
  89: 'torpedo',
  384: 'light',
  385: 'heavy',
  386: 'cruise',
  387: 'rocket',
  476: 'citadeltorpedo',
  772: 'heavyassault',
  1019: 'citadelcruise',
};
const POD_GROUP = 4808;
const LAUNCHER = /_t1\.red$/;
const PARTICLE_ATLAS = `res:/fisfx/gpuparticles/systematlas.dds${ALPHA_MAP}`;
const PARTICLE_NOISE = `res:/texture/global/noise32cube_volume.dds${VOLUME_MAP}`;
const LEAST_PART = 0.001;
const MOST_PART = 0.99;

const MISSILE_CLASSES = {
  ...PARTICLE_CLASSES,
  EveMissile: {
    name: 'string',
    warheads: 'list',
    modelTranslationCurve: 'object',
    boundingSphereCenter: 3,
    boundingSphereRadius: 'float',
  },
  EveMissileWarhead: {
    name: 'string',
    warheadLength: 'float',
    warheadRadius: 'float',
    durationEjectPhase: 'float',
    startEjectVelocity: 'float',
    acceleration: 'float',
    maxExplosionDistance: 'float',
    impactSize: 'float',
    impactDuration: 'float',
    spriteSet: 'object',
    pathOffsetNoiseScale: 'float',
    pathOffsetNoiseSpeed: 'float',
    particleEmitters: 'list',
    mesh: 'object',
    useLodLevel: 'bool',
  },
  EveSpriteSet: { name: 'string', sprites: 'list', effect: 'object' },
  EveSpriteSetItem: {
    name: 'string',
    position: 3,
    blinkRate: 'float',
    blinkPhase: 'float',
    minScale: 'float',
    maxScale: 'float',
    falloff: 'float',
    color: 4,
    boneIndex: 'uint',
  },
};

function missileFile(group, launcher) {
  if (group === POD_GROUP) return launcher.replace(LAUNCHER, '_missile.black');
  const name = MISSILES[group];
  return name && `res:/dx9/model/turret/launcher/${name}/${name}_missile.black`;
}

export function launcherMissiles({ types, dogma }, launchers) {
  const missiles = new Map();
  for (const [typeId, graphic] of launchers) {
    if (missiles.has(graphic) || toolKind({ types }, typeId) !== 'missiles') continue;
    const group = CHARGE_GROUPS.map((id) => attribute(dogma, typeId, id)).find(
      (charge) => missileFile(charge, graphic) !== undefined
    );
    const file = missileFile(group, graphic);
    const counts = new Map();
    for (const [id, { groupID, published }] of types) {
      const speed = groupID === group && published ? attribute(dogma, id, MAX_VELOCITY) : 0;
      if (speed > 0) counts.set(speed, (counts.get(speed) ?? 0) + 1);
    }
    const [usual] = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    if (file && usual) missiles.set(graphic, { file, speed: usual[0] });
  }
  return missiles;
}

const pathOf = (effect, name) =>
  effect?.resources?.find((map) => map.name === name)?.resourcePath?.toLowerCase();

const trailOf = (emitter) => {
  const middle = emitter.colorMidpoint ?? 0.5;
  const share = Math.max(LEAST_PART, Math.min(MOST_PART, 1 - middle - Math.floor(middle)));
  const some = (names) => names.map((name) => round5(emitter[name] ?? 0));
  return {
    density: round5(emitter.emissionDensity ?? 0),
    radius: round5(emitter.radius ?? 0),
    toward: four(emitter.direction ?? [0, 1, 0]).slice(0, 3),
    angle: some(['innerAngle', 'angle']),
    speed: some(['minSpeed', 'maxSpeed']),
    life: some(['minLifeTime', 'maxLifeTime']),
    sizes: [...four(emitter.sizes).slice(0, 3), round5(emitter.sizeVariance ?? 0)],
    colors: [0, 1, 2, 3].map((i) => four(emitter[`color${i}`])),
    bend: round5(-Math.log2(share)),
    tile: emitter.textureIndex ?? 0,
    spin: round5(emitter.velocityStretchRotation ?? 0),
    drag: round5(emitter.drag ?? 0),
    fall: round5(emitter.gravity ?? 0),
    swirl: [round5(emitter.turbulenceAmplitude ?? 0), emitter.turbulenceFrequency ?? 1],
  };
};

export const parseMissile = (bytes) => parseEffectParts(bytes, MISSILE_CLASSES);

export function missileLook(missile, firing, speed) {
  const [warhead] = missile?.warheads ?? [];
  if (!warhead || warhead.unread) throw new Error('its missile could not be read');
  const sprites = warhead.spriteSet?.sprites ?? [];
  const emitters = warhead.particleEmitters ?? [];
  if ([...sprites, ...emitters].some(({ unread }) => unread))
    throw new Error('a part of its missile could not be read');
  if (emitters.some((emitter) => emitter.inheritVelocity !== 0 || emitter.drag < 0))
    throw new Error('its missile leaves a trail the viewer does not draw');
  const muzzles = firing?.stretch?.length ?? 0;
  if (muzzles === 0) throw new Error('its firing effect names no muzzle');
  const lights = warhead.spriteSet?.effect;
  const maps = [
    pathOf(warhead.mesh?.opaqueAreas?.[0]?.effect, 'DiffuseMap'),
    pathOf(lights, 'DiffuseMap'),
    pathOf(lights, 'NoiseMap'),
    PARTICLE_ATLAS,
    PARTICLE_NOISE,
  ];
  if (maps.includes(undefined)) throw new Error('its missile names no texture');
  return {
    kind: 'missile',
    loops: false,
    maps,
    stretches: Array.from({ length: muzzles }, (_, i) => ({
      delay: round4(firing[`firingDelay${i + 1}`] ?? 0),
    })),
    missile: {
      speed,
      length: round4(warhead.warheadLength ?? 1),
      width: round4(warhead.warheadRadius ?? 1),
      eject: [warhead.durationEjectPhase ?? 0, warhead.startEjectVelocity ?? 0].map(round4),
      acceleration: round4(warhead.acceleration ?? 1),
      burst: round4(warhead.maxExplosionDistance ?? 40),
      wander: [warhead.pathOffsetNoiseScale ?? 0, warhead.pathOffsetNoiseSpeed ?? 1].map(round4),
      lights: sprites.map((sprite) => ({
        at: four(sprite.position).slice(0, 3),
        color: four(sprite.color).slice(0, 3),
        scale: [sprite.minScale ?? 0, sprite.maxScale ?? 0].map(round4),
        rate: round5(sprite.blinkRate ?? 0),
        flat: round5(sprite.blinkPhase ?? 0),
        falloff: round4(sprite.falloff ?? 0),
      })),
      trails: emitters.map(trailOf),
    },
  };
}

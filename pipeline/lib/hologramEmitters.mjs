import { compose, reachOf, rowOf } from './hologramEffects.mjs';
import { burstOf, coloured, MASK_SHADER, warpEmits } from './hologramFog.mjs';
import { withDefaults } from './hologramParticles.mjs';
import { round4, round5 } from './hologramSkins.mjs';

export const SPRITE_SHADER = /\/specialfx\/particles\/dynamic\/1layerdynv2\.fx$/i;
export const GPU_ATLAS = 'res:/fisfx/gpuparticles/systematlas.dds';
export const GPU_NOISE = 'res:/texture/global/noise32cube_volume.dds';
export const MAX_EMITTER_PARTICLES = 4096;

const EMITTING = ['steady', 'bursts', 'unsteered'];
const GPU_EMITTER = /^Tr2Gpu(Unique|Shared)Emitter$/;
const DYNAMIC = 'Tr2DynamicEmitter';
const SPHERE = 'Tr2SphereShapeAttributeGenerator';
const UNIFORM = 'Tr2RandomUniformAttributeGenerator';
const DRAG = 'Tr2ParticleDragForce';
const FLUID = 'Tr2ParticleFluidDragForce';
const ATTRACTOR = 'Tr2ParticleAttractorForce';
const DIRECT = /^(Tr2|Eve)ParticleDirectForce$/;
const [LIFETIME, MASS, CUSTOM] = [0, 3, 4];
const [SIZE, TURN, SPIN, CELL] = [0, 1, 2, 3];
const DEGREES = Math.PI / 180;
const MIDPOINT_RANGE = [0.001, 0.99];

const SPRITE_DEFAULTS = {
  Color1: [1, 1, 1, 0],
  Color2: [0.5, 0.5, 0.5, 0],
  Color3: [0, 0, 0, 0],
  ColorMidpoint: [0.5],
  SpriteColor: [1, 1, 1, 1],
  SpriteFactors: [0, 0, 0, 1],
  SpriteFactors2: [0.05],
  VelocityStretch: [0],
  UseWorldScale: [0],
  Layer1TexCoordModifier: [1, 1, 0, 0],
  Layer2TexCoordModifier: [1, 1, 0, 0],
  Layer1TexCoordSpeed: [0, 0],
  Layer2TexCoordSpeed: [0, 0],
  DistanceScalingParams: [0, 100, 1, 0.5],
};

const GPU_DEFAULTS = {
  continuousEmitter: true,
  position: [0, 0, 0],
  direction: [0, 1, 0],
  radius: 0,
  angle: 0,
  innerAngle: 0,
  minSpeed: 0,
  maxSpeed: 0,
  minLifeTime: 0,
  maxLifeTime: 0,
  sizes: [0, 0, 0],
  sizeVariance: 0,
  color0: [0, 0, 0, 0],
  color1: [0, 0, 0, 0],
  color2: [0, 0, 0, 0],
  color3: [0, 0, 0, 0],
  colorMidpoint: 0.5,
  textureIndex: 0,
  velocityStretchRotation: 0,
  drag: 0,
  gravity: 0,
  turbulenceAmplitude: 0,
  turbulenceFrequency: 1,
  attractorPosition: [0, 0, 0],
  attractorStrength: 0,
  scaledByParent: false,
};

const rounded = (values) => values.map(round5);

const transformed = (matrix, [x, y, z], w = 1) =>
  [0, 1, 2].map(
    (axis) => x * matrix[axis] + y * matrix[4 + axis] + z * matrix[8 + axis] + w * matrix[12 + axis]
  );

const unit = (vector) => {
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
};

export function gpuEmitter(given, frame) {
  const emitter = { ...GPU_DEFAULTS, ...given };
  if (!emitter.continuousEmitter) return { why: 'a GPU emitter that only emits when told to' };
  if (!(emitter.maxLifeTime > 0) || !(Math.max(...emitter.sizes) > 0)) return null;
  const colours = [emitter.color0, emitter.color1, emitter.color2, emitter.color3];
  if (!colours.some((colour) => colour[3] > 0)) return null;
  const scale = emitter.scaledByParent ? reachOf(frame) : 1;
  const midpoint = emitter.colorMidpoint;
  return {
    emitter: {
      kind: 'gpu',
      life: rounded([emitter.minLifeTime, emitter.maxLifeTime]),
      at: rounded(transformed(frame, emitter.position)),
      direction: rounded(unit(transformed(frame, emitter.direction, 0))),
      cone: rounded([emitter.innerAngle, emitter.angle >= Math.PI / 2 ? Math.PI : emitter.angle]),
      radius: round5(emitter.radius * scale),
      speed: rounded([emitter.minSpeed * scale, emitter.maxSpeed * scale]),
      sizes: rounded(emitter.sizes.map((value) => value * scale)),
      variance: round4(emitter.sizeVariance),
      colours: rounded(colours.flat()),
      exponent: round5(
        Math.max(
          MIDPOINT_RANGE[0],
          Math.min(MIDPOINT_RANGE[1], 1 - midpoint - Math.floor(midpoint))
        )
      ),
      tile: emitter.textureIndex,
      stretch: round5(emitter.velocityStretchRotation),
      drag: round5(emitter.drag),
      gravity: round5(emitter.gravity * scale),
      turbulence: rounded([emitter.turbulenceAmplitude * scale, emitter.turbulenceFrequency]),
      ...(emitter.attractorStrength === 0
        ? {}
        : {
            attractor: rounded([
              ...transformed(frame, emitter.attractorPosition),
              emitter.attractorStrength * scale,
            ]),
          }),
    },
    maps: [GPU_ATLAS, GPU_NOISE],
    lifeMax: Math.max(emitter.minLifeTime, emitter.maxLifeTime),
  };
}

export function lookOf(draw) {
  const given = (name) => {
    const value = [draw.parameters?.[name] ?? []].flat();
    return [...value, ...SPRITE_DEFAULTS[name].slice(value.length)];
  };
  const masked = MASK_SHADER.test(draw.shader ?? '');
  const { TexMapLayer1: one, TexMapLayer2: two, MaskMap: mask } = draw.textures;
  const maps = masked ? [one, two, mask] : [one];
  if (maps.some((map) => !map)) return { why: 'a particle layer with a texture missing' };
  const [lighten, turn, cover, cells] = given('SpriteFactors');
  return {
    maps,
    worldScaled: given('UseWorldScale')[0] > 0,
    look: {
      kind: masked ? 'mask' : 'sprite',
      colours: rounded([
        ...given('Color1'),
        ...given('Color2'),
        ...given('Color3'),
        ...given('SpriteColor'),
      ]),
      midpoint: round4(given('ColorMidpoint')[0]),
      factors: rounded([lighten, turn, cover, masked ? 1 : Math.max(1, cells)]),
      stretch: round5(given('VelocityStretch')[0]),
      ramp: round5(given('SpriteFactors2')[0]),
      ...(masked
        ? {
            layers: rounded([
              ...given('Layer1TexCoordModifier'),
              ...given('Layer2TexCoordModifier'),
              ...given('Layer1TexCoordSpeed').slice(0, 2),
              ...given('Layer2TexCoordSpeed').slice(0, 2),
            ]),
          }
        : { distance: rounded(given('DistanceScalingParams')) }),
    },
  };
}

export const systemOf = (emitter, row) =>
  row.systems.find(({ name }) => name && name === emitter.particleSystem) ?? row.systems[0];

export function spriteEmitter(emitter, row, look, fluid = false) {
  const generators = (emitter.generators ?? []).map(withDefaults);
  const system = systemOf(emitter, row) ?? {};
  const uniform = (elementType, name) =>
    generators.find(
      (g) =>
        g.class === UNIFORM &&
        g.elementType === elementType &&
        (name === undefined || g.customName === name)
    );
  const custom = (usage) => {
    const name = (system.customs ?? []).find(([index]) => index === usage)?.[1];
    return name === undefined ? undefined : uniform(CUSTOM, name);
  };
  const sphere = generators.find((g) => g.class === SPHERE);
  const life = uniform(LIFETIME);
  const sizes = custom(SIZE);
  if (!sphere) return { why: 'an emitter with no sphere generator' };
  if (!life) return { why: 'an emitter with no lifetime' };
  if (!sizes) return { why: 'an emitter with no size element' };
  const lives = [life.minRange[1], life.maxRange[1]];
  if (!(Math.max(...lives) > 0)) return null;
  const forces = system.forces ?? [];
  if (forces.some(({ class: name }) => name !== DRAG && name !== ATTRACTOR && !DIRECT.test(name) && !(fluid && name === FLUID)))
    return { why: 'a system with a force other than drag, attraction and a push' };
  const push = forces
    .filter((force) => DIRECT.test(force.class))
    .reduce((sum, { force = [1, 1, 1] }) => sum.map((value, axis) => value + force[axis]), [0, 0, 0]);
  const attractor = forces.find((force) => force.class === ATTRACTOR);
  const thick = fluid && forces.find((force) => force.class === FLUID);
  const drag = (thick || forces.find((force) => force.class === DRAG))?.drag ?? 0;
  const placed = compose([1, 1, 1], sphere.rotation, sphere.position);
  const range = (g, axis = 0) => [g?.minRange[axis] ?? 0, g?.maxRange[axis] ?? 0];
  const reach = look.worldScaled ? reachOf(row.frame) : 1;
  const shrinks = look.look.kind === 'mask' ? reach ** 2 : reach;
  const mass = uniform(MASS);
  return {
    emitter: {
      ...look.look,
      stretch: round5(look.look.stretch / shrinks),
      life: rounded(lives),
      at: rounded(rowOf(row.frame, 3)),
      basis: rounded([0, 1, 2].flatMap((axis) => rowOf(row.frame, axis))),
      spawn: rounded(rowOf(placed, 3)),
      aim: rounded([0, 1, 2].flatMap((axis) => rowOf(placed, axis))),
      radius: rounded([sphere.minRadius, sphere.maxRadius]),
      phi: rounded([sphere.minPhi * DEGREES, sphere.maxPhi * DEGREES]),
      theta: rounded([sphere.minTheta * DEGREES, sphere.maxTheta * DEGREES]),
      speed: rounded([sphere.minSpeed, sphere.maxSpeed]),
      size: rounded([...range(sizes, 0), ...range(sizes, 1)].map((value) => value * reach)),
      turn: rounded(range(custom(TURN))),
      spin: rounded(range(custom(SPIN))),
      cell: rounded(range(custom(CELL))),
      mass: rounded(mass ? [mass.minRange[0], mass.maxRange[0]] : [1, 1]),
      drag: round4(drag),
      ...(thick ? { fluid: true } : {}),
      ...(push.some((value) => value !== 0) ? { push: rounded(push) } : {}),
      ...(attractor
        ? { attractor: rounded([...attractor.position, attractor.magnitude]) }
        : {}),
    },
    maps: look.maps,
    lifeMax: Math.max(...lives),
  };
}

const drawnBy = (row) =>
  row.draws.filter(
    (draw) =>
      draw.area === 'additiveAreas' &&
      (SPRITE_SHADER.test(draw.shader ?? '') ||
        (row.kind === 'other' && MASK_SHADER.test(draw.shader ?? '')))
  );

function emittersOf(row, colors) {
  const draws = drawnBy(row);
  const look = draws.length === 1 ? lookOf(coloured(draws[0], colors)) : null;
  return row.emitters.map((emitter) => {
    if (GPU_EMITTER.test(emitter.class)) return gpuEmitter(emitter, row.frame);
    if (emitter.class !== DYNAMIC || !look) return null;
    return look.why ? { why: look.why } : spriteEmitter(emitter, row, look);
  });
}

function unread(row) {
  if (row.emitterKinds.some((name) => GPU_EMITTER.test(name))) return null;
  if (drawnBy(row).length === 1 || row.kind === 'fog' || row.kind === 'flame') return null;
  const shaders = row.draws.map((draw) => draw.shader?.split('/').pop()).join(' and ');
  return `a particle system drawn with ${shaders || 'no shader'}`;
}

export function emitterEntry(rows, inWarp = false, colors = {}) {
  const emitters = [];
  const skipped = new Set();
  let held = 0;
  for (const row of rows) {
    if (!(inWarp ? warpEmits(row) : EMITTING.includes(row.state))) continue;
    if (row.propagator !== null) {
      skipped.add('a particle system an effect propagator fires on an event');
      continue;
    }
    const frame = row.restFrame ?? row.frame;
    if ([0, 1, 2].every((axis) => !rowOf(frame, axis).some((value) => value !== 0))) {
      skipped.add('a particle system scaled to nothing at rest');
      continue;
    }
    const why = unread(row);
    if (why) skipped.add(why);
    const rates = inWarp ? row.warpRates : row.rates;
    emittersOf({ ...row, frame }, colors).forEach((made, i) => {
      if (!made) return;
      const rate = Math.max(0, ...[rates[i] ?? 0].flat());
      if (!(rate > 0)) return;
      if (made.why) {
        skipped.add(made.why);
        return;
      }
      const curve = inWarp ? null : row.rateCurves?.[i];
      if (curve?.once && curve.period < made.lifeMax) {
        skipped.add('an emitter its curve fires once');
        return;
      }
      const slots = Math.max(1, Math.ceil(rate * made.lifeMax));
      const capacity =
        made.emitter.kind === 'gpu' ? Infinity : systemOf(row.emitters[i], row)?.maxParticleCount;
      const kept = Math.min(slots, capacity || Infinity);
      if (held + kept > MAX_EMITTER_PARTICLES) {
        skipped.add(`particles past the ${MAX_EMITTER_PARTICLES} a hull may carry`);
        return;
      }
      held += kept;
      const burst = inWarp ? [] : burstOf(row.rateCurves?.[i]);
      emitters.push({
        ...made.emitter,
        rate: round5(rate),
        slots: kept,
        ...(burst.length > 0 ? { burst } : {}),
        maps: made.maps,
      });
    });
  }
  return { emitters, skipped: [...skipped] };
}

export const emitterTextures = (entries) => [
  ...new Set(entries.flatMap(({ emitters }) => emitters.flatMap((emitter) => emitter.maps))),
];

export function emitterEntries(picked, files) {
  const made = {};
  const problems = new Set();
  for (const [key, { centre, size, emitters }] of Object.entries(picked)) {
    const [hull, faction] = key.split('__');
    const kept = emitters.flatMap((emitter) => {
      if (!emitter.maps.every((map) => files.has(map))) {
        problems.add(`${hull}: a particle texture could not be converted, so it is not drawn`);
        return [];
      }
      return [{ ...emitter, maps: emitter.maps.map((map) => files.get(map)) }];
    });
    made[hull] ??= {};
    made[hull][faction] = { centre: rounded(centre), size: round5(size), emitters: kept };
  }
  return { emitters: made, problems: [...problems] };
}

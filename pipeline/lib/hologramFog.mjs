import { compose, mixed, multiply, reachOf, rowOf } from './hologramEffects.mjs';
import { withDefaults } from './hologramParticles.mjs';
import { round4, round5 } from './hologramSkins.mjs';

export const FOG_SHADER = /\/specialfx\/particles\/motionvector\.fx$/i;
export const MASK_SHADER = /\/specialfx\/particles\/dynamic\/2layerdynmaskv2\.fx$/i;
export const FOG_FLOATS = 32;
export const MAX_FOG_PARTICLES = 256;
export const BURST_SAMPLES = 8;
const EMITTING = ['steady', 'bursts', 'unsteered'];
const SPHERE = 'Tr2SphereShapeAttributeGenerator';
const UNIFORM = 'Tr2RandomUniformAttributeGenerator';
const DRAG = 'Tr2ParticleDragForce';
const LIFETIME = 0;
const CUSTOM = 4;
const [SIZE, TURN, SPIN] = [0, 1, 2];
const DEGREES = Math.PI / 180;
const LEGACY_CUSTOMS = [
  [SIZE, 'sizeDynamic'],
  [TURN, 'rotation'],
  [SPIN, 'rotationVelocity'],
];
const MOTION_DEFAULTS = {
  AtlasInfo: [6, 6, 10, 1],
  Colors: [0, 1, 1, 0.01],
  Colors2: [1, 1, 1, 1],
  SelfIllumination: [0, 1, 1, 0],
  UseWorldScale: [0],
};
const MASK_DEFAULTS = {
  Color1: [1, 1, 1, 0],
  Color2: [0.5, 0.5, 0.5, 0],
  Color3: [0, 0, 0, 0],
  ColorMidpoint: [0.5],
  SpriteColor: [1, 1, 1, 1],
  SpriteFactors: [0, 0, 0, 1],
  Layer1TexCoordModifier: [1, 1, 0, 0],
  Layer2TexCoordModifier: [1, 1, 0, 0],
  Layer1TexCoordSpeed: [0, 0, 0, 0],
  Layer2TexCoordSpeed: [0, 0, 0, 0],
  UseWorldScale: [0],
};

const parameter = (draw, defaults, name) => {
  const given = [draw.parameters?.[name] ?? []].flat();
  return [...given, ...defaults[name].slice(given.length)];
};

function emitterRow(emitter, rate, world, centre, size, customs, worldScaled, legacy) {
  const generators = (emitter.generators ?? []).map(withDefaults);
  const custom = (usage) => {
    const name = customs.find(([index]) => index === usage)?.[1];
    return generators.find(
      (g) => g.class === UNIFORM && g.elementType === CUSTOM && g.customName === name
    );
  };
  const sphere = generators.find((g) => g.class === SPHERE);
  const life = generators.find((g) => g.class === UNIFORM && g.elementType === LIFETIME);
  const sizes = custom(SIZE);
  if (!sphere) return { why: 'an emitter with no sphere generator' };
  if (!life) return { why: 'an emitter with no lifetime' };
  if (!sizes) return { why: 'an emitter with no size element' };
  const placed = multiply(compose([1, 1, 1], sphere.rotation, sphere.position), world);
  const reach = (worldScaled ? reachOf(world) : 1) / size;
  const lives = [life.minRange[1], life.maxRange[1]];
  if (!(Math.max(...lives) > 0)) return { why: 'an emitter whose particles never live' };
  const range = (g, axis = 0) => [g?.minRange[axis] ?? 0, g?.maxRange[axis] ?? 0];
  return {
    row: [
      ...rowOf(placed, 3).map((value, axis) => round5((value - centre[axis]) / size)),
      ...[0, 1, 2].flatMap((axis) => rowOf(placed, axis).map((value) => round5(value / size))),
      sphere.minRadius,
      sphere.maxRadius,
      sphere.minPhi * DEGREES,
      sphere.maxPhi * DEGREES,
      sphere.minTheta * DEGREES,
      sphere.maxTheta * DEGREES,
      sphere.minSpeed,
      sphere.maxSpeed,
      rate,
      Math.min(...lives),
      Math.max(...lives),
      ...range(sizes, 0).map((value) => value * reach),
      ...range(sizes, 1).map((value) => value * reach),
      ...range(custom(TURN)).map((value) => (legacy ? value * DEGREES : value)),
      ...range(custom(SPIN)),
    ].map(round5),
    lifeMax: Math.max(...lives),
  };
}

export function burstOf(curve) {
  const values = (curve?.values ?? []).map((value) => Math.max(0, value));
  const peak = Math.max(0, ...values);
  if (!(peak > 0) || values.length < 2 || !(curve.period > 0)) return [];
  const step = curve.period / (values.length - 1);
  const first = Math.max(0, values.findIndex((value) => value > 0) - 1);
  const last = Math.min(values.length - 1, values.findLastIndex((value) => value > 0) + 1);
  const at = (index) => {
    const low = Math.floor(index);
    const high = Math.min(values.length - 1, low + 1);
    return values[low] + (values[high] - values[low]) * (index - low);
  };
  const samples = Array.from({ length: BURST_SAMPLES }, (_, k) =>
    at(first + ((last - first) * k) / (BURST_SAMPLES - 1))
  );
  return [curve.period, (last - first) * step, ...samples.map((value) => value / peak)].map(round4);
}

function motionLook(draw) {
  const { TextureMap: texture, ColorRampMap: ramp } = draw.textures;
  const { GradientMap: flow, SelfIlluminationGradientMap: glow } = draw.textures;
  if (!texture || !ramp) return { why: 'a system with no flipbook or no colour ramp' };
  const option = draw.options?.COLOR_RAMP ?? 'COLOR_RAMP_DISABLED';
  if (option !== 'COLOR_RAMP_ENABLED' && option !== 'COLOR_RAMP_2_RAMPS')
    return { why: `a motion vector system coloured by ${option}` };
  const [columns, rows, , loop] = parameter(draw, MOTION_DEFAULTS, 'AtlasInfo');
  const [low, high, brightness, strength] = parameter(draw, MOTION_DEFAULTS, 'Colors');
  const alpha = parameter(draw, MOTION_DEFAULTS, 'Colors2')[3];
  const [glowLow, glowHigh, glowScale] = parameter(draw, MOTION_DEFAULTS, 'SelfIllumination');
  const twoRamps = option === 'COLOR_RAMP_2_RAMPS' && glow && glowScale > 0;
  return {
    look: {
      maps: [texture, ramp],
      atlas: [Math.max(1, columns), Math.max(1, rows)],
      brightness: round4(brightness),
      look: [low, high, flow ? strength : 0, alpha, loop > 0 ? 1 : 0].map(round4),
      ...(flow && strength > 0 ? { flow } : {}),
      ...(twoRamps ? { glow, glowLook: [glowLow, glowHigh, glowScale].map(round4) } : {}),
    },
    worldScaled: parameter(draw, MOTION_DEFAULTS, 'UseWorldScale')[0] > 0,
  };
}

function maskLook(draw) {
  const { TexMapLayer1: one, TexMapLayer2: two, MaskMap: mask } = draw.textures;
  if (!one || !two || !mask) return { why: 'a masked flame with a layer or its mask missing' };
  const get = (name) => parameter(draw, MASK_DEFAULTS, name);
  const [lighten, turn, cover] = get('SpriteFactors');
  return {
    look: {
      maps: [one, two, mask],
      colours: [
        ...get('Color1'),
        ...get('Color2'),
        ...get('Color3'),
        ...get('SpriteColor'),
        ...get('Layer1TexCoordModifier'),
        ...get('Layer2TexCoordModifier'),
        ...get('Layer1TexCoordSpeed').slice(0, 2),
        ...get('Layer2TexCoordSpeed').slice(0, 2),
        get('ColorMidpoint')[0],
        lighten,
        cover,
        turn,
      ].map(round4),
    },
    worldScaled: get('UseWorldScale')[0] > 0,
  };
}

const lifeOf = (emitter) => {
  const life = (emitter.generators ?? [])
    .map(withDefaults)
    .find((g) => g.class === UNIFORM && g.elementType === LIFETIME);
  return life ? (life.minRange[1] + life.maxRange[1]) / 2 : 0;
};

function poolShare(emitters, rateOf, capacity) {
  const wanted = emitters.reduce((sum, emitter, i) => sum + rateOf(i) * lifeOf(emitter), 0);
  return capacity > 0 && wanted > capacity ? capacity / wanted : 1;
}

const dragOf = (row) =>
  (row.systems ?? []).flatMap((system) => system.forces ?? []).find((f) => f.class === DRAG)
    ?.drag ?? 0;

function factionColour(source, colors) {
  if (typeof source === 'string') return colors[source];
  const { color1, color2 } = source;
  if ([color1, color2].some((value) => typeof value === 'string' && !colors[value]))
    return undefined;
  const named = (value) =>
    typeof value === 'string' ? [...colors[value], 1] : (value ?? undefined);
  return mixed({ ...source, color1: named(color1), color2: named(color2) }).slice(0, 3);
}

export function coloured(draw, colors) {
  const parameters = { ...draw.parameters };
  for (const [name, [source, scale]] of Object.entries(draw.inherits ?? {})) {
    const rgb = factionColour(source, colors);
    if (rgb) parameters[name] = [...rgb.map((value) => value * scale), parameters[name]?.[3] ?? 1];
  }
  return { ...draw, parameters };
}

function particleDraw(row, rates, curves, centre, size, masked, legacy, colors) {
  const shader = masked ? MASK_SHADER : FOG_SHADER;
  const draws = row.draws.filter((draw) => shader.test(draw.shader ?? ''));
  if (draws.length !== 1)
    return {
      why: `a system not drawn with one ${masked ? 'masked flame' : 'motion vector'} shader`,
    };
  const draw = coloured(draws[0], colors);
  const area = masked ? 'additiveAreas' : 'transparentAreas';
  if (draw.area !== area) return { why: `a system drawn in ${draw.area}` };
  const made = masked ? maskLook(draw) : motionLook(draw);
  if (made.why) return made;
  const capacity = Math.max(...row.systems.map((system) => system.maxParticleCount), 0);
  const customs = legacy ? LEGACY_CUSTOMS : (row.systems[0]?.customs ?? []);
  const emitters = [];
  const bursts = [];
  const skipped = [];
  const rateOf = (i) => {
    const given = rates[i] ?? 0;
    return legacy ? (typeof given === 'number' ? given : 0) : Math.max(0, ...[given].flat());
  };
  const steady = !curves?.some((curve) => burstOf(curve).length > 0);
  const share = steady ? poolShare(row.emitters, rateOf, capacity) : 1;
  row.emitters.forEach((emitter, i) => {
    if (emitter.class !== 'Tr2DynamicEmitter') return skipped.push(`a ${emitter.class}`);
    const rate = rateOf(i) * share;
    if (!(rate > 0)) return undefined;
    const scaled = legacy || made.worldScaled;
    const placed = emitterRow(emitter, rate, row.frame, centre, size, customs, scaled, legacy);
    if (placed.why) return skipped.push(placed.why);
    const slots = Math.max(1, Math.min(capacity || Infinity, Math.ceil(rate * placed.lifeMax)));
    emitters.push([...placed.row, slots]);
    bursts.push(legacy ? [] : burstOf(curves?.[i]));
    return undefined;
  });
  const drag = dragOf(row);
  return {
    draw: {
      ...made.look,
      emitters,
      ...(bursts.some((burst) => burst.length > 0) ? { bursts } : {}),
      ...(drag > 0 ? { drag: round4(drag) } : {}),
    },
    skipped,
  };
}

export const warpEmits = (row) =>
  row.state !== 'hidden' && !row.hiddenInWarp && (row.warpRates ?? []).some((rate) => rate > 0);

function capped(draw, carried) {
  const emitters = [];
  const bursts = [];
  let held = carried;
  draw.emitters.forEach((emitter, i) => {
    const slots = emitter[FOG_FLOATS - 1];
    if (held + slots > MAX_FOG_PARTICLES) return;
    held += slots;
    emitters.push(emitter);
    if (draw.bursts) bursts.push(draw.bursts[i]);
  });
  return {
    draw: { ...draw, emitters, ...(draw.bursts ? { bursts } : {}) },
    carried: held,
    dropped: emitters.length < draw.emitters.length,
  };
}

function particleEntry(rows, centre, size, inWarp, kind, lists, legacy = false, colors = {}) {
  const found = Object.fromEntries(lists.map(([name]) => [name, []]));
  const skipped = [];
  let carried = 0;
  for (const row of rows) {
    if (row.kind !== kind || !(inWarp ? warpEmits(row) : EMITTING.includes(row.state))) continue;
    const [name, masked] =
      lists.find(([, isMasked]) =>
        row.draws.some((draw) => (isMasked ? MASK_SHADER : FOG_SHADER).test(draw.shader ?? ''))
      ) ?? lists[0];
    const made = inWarp
      ? particleDraw(row, row.warpRates, null, centre, size, masked, legacy, colors)
      : particleDraw(row, row.rates, row.rateCurves, centre, size, masked, legacy, colors);
    if (made.why) {
      skipped.push(made.why);
      continue;
    }
    skipped.push(...made.skipped);
    const held = capped(made.draw, carried);
    carried = held.carried;
    if (held.dropped)
      skipped.push(`${kind} past the ${MAX_FOG_PARTICLES} particles a hull may carry`);
    if (held.draw.emitters.length > 0) found[name].push(held.draw);
  }
  return { ...found, skipped: [...new Set(skipped)] };
}

export const fogEntry = (rows, centre, size, inWarp = false) =>
  particleEntry(rows, centre, size, inWarp, 'fog', [['draws', false]], true);

export const flameEntry = (rows, centre, size, inWarp = false, colors = {}) =>
  particleEntry(
    rows,
    centre,
    size,
    inWarp,
    'flame',
    [
      ['draws', false],
      ['masks', true],
    ],
    false,
    colors
  );

const filesOf = (draw) => [
  ...draw.maps,
  ...(draw.flow ? [draw.flow] : []),
  ...(draw.glow ? [draw.glow] : []),
];

export const fogTextures = (entries) => [
  ...new Set(
    entries.flatMap((entry) => [...(entry.draws ?? []), ...(entry.masks ?? [])].flatMap(filesOf))
  ),
];

export function fogEntries(picked, files) {
  const fog = {};
  const problems = new Set();
  for (const [key, entry] of Object.entries(picked)) {
    const [hull, faction] = key.split('__');
    const named = (list = []) =>
      list.flatMap((draw) => {
        if (!filesOf(draw).every((map) => files.has(map))) {
          problems.add(`${hull}: a particle texture could not be converted, so it is not drawn`);
          return [];
        }
        return [
          {
            ...draw,
            maps: draw.maps.map((map) => files.get(map)),
            ...(draw.flow ? { flow: files.get(draw.flow) } : {}),
            ...(draw.glow ? { glow: files.get(draw.glow) } : {}),
          },
        ];
      });
    const draws = named(entry.draws);
    const masks = named(entry.masks);
    if (draws.length === 0 && masks.length === 0) continue;
    fog[hull] ??= {};
    fog[hull][faction] = { draws, ...(masks.length > 0 ? { masks } : {}) };
  }
  return { fog, problems: [...problems] };
}

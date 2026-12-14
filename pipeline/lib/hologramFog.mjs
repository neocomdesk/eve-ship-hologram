import { compose, multiply, reachOf, rowOf } from './hologramEffects.mjs';
import { withDefaults } from './hologramParticles.mjs';
import { round4, round5 } from './hologramSkins.mjs';

export const FOG_SHADER = /\/specialfx\/particles\/motionvector\.fx$/i;
export const FOG_FLOATS = 32;
export const MAX_FOG_PARTICLES = 256;
const EMITTING = ['steady', 'bursts', 'unsteered'];
const SPHERE = 'Tr2SphereShapeAttributeGenerator';
const UNIFORM = 'Tr2RandomUniformAttributeGenerator';
const LIFETIME = 0;
const DEGREES = Math.PI / 180;

const custom = (generators, name) =>
  generators.find((g) => g.class === UNIFORM && g.elementType === 4 && g.customName === name);

function emitterRow(emitter, rate, world, centre, size) {
  const generators = (emitter.generators ?? []).map(withDefaults);
  const sphere = generators.find((g) => g.class === SPHERE);
  const life = generators.find((g) => g.class === UNIFORM && g.elementType === LIFETIME);
  const sizes = custom(generators, 'sizeDynamic');
  if (!sphere) return { why: 'an emitter with no sphere generator' };
  if (!life) return { why: 'an emitter with no lifetime' };
  if (!sizes) return { why: 'an emitter with no sizeDynamic' };
  const placed = multiply(compose([1, 1, 1], sphere.rotation, sphere.position), world);
  const reach = reachOf(world) / size;
  const turn = custom(generators, 'rotation');
  const spin = custom(generators, 'rotationVelocity');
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
      ...range(turn).map((value) => value * DEGREES),
      ...range(spin),
    ].map(round5),
    lifeMax: Math.max(...lives),
  };
}

function fogDraw(row, rates, centre, size) {
  const draws = row.draws.filter((draw) => FOG_SHADER.test(draw.shader ?? ''));
  if (draws.length !== 1) return { why: 'a system not drawn with one motion vector shader' };
  const [draw] = draws;
  if (draw.area !== 'transparentAreas') return { why: `a system drawn in ${draw.area}` };
  const { TextureMap: texture, ColorRampMap: ramp } = draw.textures;
  if (!texture || !ramp) return { why: 'a system with no flipbook or no colour ramp' };
  const [columns, rows] = draw.parameters.AtlasInfo ?? [1, 1];
  const brightness = draw.parameters.Colors?.[2] ?? 1;
  const capacity = Math.max(...row.systems.map((system) => system.maxParticleCount), 0);
  const emitters = [];
  const skipped = [];
  row.emitters.forEach((emitter, i) => {
    if (emitter.class !== 'Tr2DynamicEmitter') return skipped.push(`a ${emitter.class}`);
    const rate = rates[i];
    if (!(rate > 0)) return undefined;
    const made = emitterRow(emitter, rate, row.frame, centre, size);
    if (made.why) return skipped.push(made.why);
    const slots = Math.max(1, Math.min(capacity || Infinity, Math.ceil(rate * made.lifeMax)));
    emitters.push([...made.row, slots]);
    return undefined;
  });
  return {
    draw: {
      maps: [texture, ramp],
      atlas: [Math.max(1, columns), Math.max(1, rows)],
      brightness: round4(brightness),
      emitters,
    },
    skipped,
  };
}

const warpEmits = (row) =>
  row.state !== 'hidden' && !row.hiddenInWarp && (row.warpRates ?? []).some((rate) => rate > 0);

export function fogEntry(rows, centre, size, inWarp = false) {
  const draws = [];
  const skipped = [];
  let carried = 0;
  for (const row of rows) {
    if (row.kind !== 'fog' || !(inWarp ? warpEmits(row) : EMITTING.includes(row.state))) continue;
    const made = fogDraw(row, inWarp ? row.warpRates : row.rates, centre, size);
    if (made.why) {
      skipped.push(made.why);
      continue;
    }
    skipped.push(...made.skipped);
    const kept = [];
    for (const emitter of made.draw.emitters) {
      const slots = emitter[FOG_FLOATS - 1];
      if (carried + slots > MAX_FOG_PARTICLES) {
        skipped.push(`fog past the ${MAX_FOG_PARTICLES} particles a hull may carry`);
        continue;
      }
      carried += slots;
      kept.push(emitter);
    }
    if (kept.length > 0) draws.push({ ...made.draw, emitters: kept });
  }
  return { draws, skipped: [...new Set(skipped)] };
}

export const fogTextures = (entries) => [
  ...new Set(entries.flatMap((entry) => entry.draws.flatMap((draw) => draw.maps))),
];

export function fogEntries(picked, files) {
  const fog = {};
  const problems = new Set();
  for (const [key, entry] of Object.entries(picked)) {
    const [hull, faction] = key.split('__');
    const draws = entry.draws.flatMap((draw) => {
      if (!draw.maps.every((map) => files.has(map))) {
        problems.add(`${hull}: a fog texture could not be converted, so its fog is not drawn`);
        return [];
      }
      return [{ ...draw, maps: draw.maps.map((map) => files.get(map)) }];
    });
    if (draws.length === 0) continue;
    fog[hull] ??= {};
    fog[hull][faction] = { draws };
  }
  return { fog, problems: [...problems] };
}

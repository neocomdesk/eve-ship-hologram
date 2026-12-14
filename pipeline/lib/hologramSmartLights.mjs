import {
  compose,
  DRAWN_OPTIONS,
  EFFECT_VERTEX_CAP,
  effectEntry,
  MORE_VERTEX_CAP,
  entryVertices,
  everyNode,
  FLARE,
  hidden,
  IDENTITY,
  lengthOf,
  listed,
  multiply,
  rowOf,
  SHADERS,
  SMART_LIGHT_SET,
  uberLayer,
} from './hologramEffects.mjs';
import { evaluate } from './hologramExpression.mjs';
import { onShipFrame, ridden, rideOf, rides, shining } from './hologramPointLights.mjs';
import { COLOR_TYPE_NAMES, round4 } from './hologramSkins.mjs';
import { unit } from './hologramSpins.mjs';

export const SMART_FLARE_CAP = 96;
export const SMART_BEAM_CAP = 24;
export const SMART_FLARE_MORE = 416;
export const SMART_BEAM_MORE = 72;
const CAPS = { flares: SMART_FLARE_CAP, beams: SMART_BEAM_CAP };
const MORE_CAPS = { flares: SMART_FLARE_MORE, beams: SMART_BEAM_MORE };
export const WIDEST_FLARE = 0.12;
const BEAM_SHADER = `${SHADERS}ubershaderinstanced.fx`;
const BEAM_OPTIONS = { ...DRAWN_OPTIONS, UBER_DEPTH: ['UBER_DEPTH_OFF', 'UBER_DEPTH_ON'] };
const TURNS_TO_EYE = 2;
const WHITE = [1, 1, 1, 1];
const UNIT = [1, 1, 1];
const ORIGIN = [0, 0, 0];
const LUMA = [0.299, 0.587, 0.114];
const SHARE = 'EveSmartLightColorShareGroup';
const QUAD = 'EveSmartLightQuad';
const BEAM = 'EveSmartLightMesh';
const SPOT_LAMP = 'EveSmartLightSpotLight';
const LAMPS = ['EveSmartLightPointLight', SPOT_LAMP];
const DEGREE = Math.PI / 180;
const COLOR = 'EveSmartLightAttributeModifierColor';
const NOISE = 'EveSmartLightAttributeModifierNoise';
const LISTENER = 'EveSmartLightAttributeModifierControllerVariableListener';
const FORMULA = 'EveSmartLightAttributeModifierExpressionBucket';
const CAMERA = 'EveSmartLightAttributeModifierCameraDependency';
const PARENT_LOCATORS = 'EveDistributionPlacementGeneratorParentLocators';
const OWN_LOCATORS = 'EveDistributionPlacementGeneratorLocators';
const BURST = 'EveDistributionSpawnerBurst';
const IN_SPACE = { isDocked: 0, IsWarping: 0 };
const IN_WARP = { isDocked: 0, IsWarping: 1 };
let sent = IN_SPACE;
const REST = {
  variables: { shipSpeed: 0, shipMaxSpeed: 1, time: 0 },
  functions: { min: Math.min, max: Math.max, abs: Math.abs },
};

const moved = (offset, frame) => rowOf(multiply(compose(UNIT, undefined, offset), frame), 3);
const dark = (color) => Math.max(...color) <= 0;
const clamped = (value) => Math.min(1, Math.max(0, value));
const unseen = () => new Error('a light that changes with the view in a way that is not drawn');

function heard(listener) {
  const name = listener.variableName ?? '';
  if (!Object.hasOwn(sent, name)) throw new Error(`a light that follows ${name || 'nothing'}`);
  return listener.invertReceivedValue ? sent[name] < 1 : sent[name] > 0;
}

function colorOf(own, useFaction, index, colors) {
  const name = COLOR_TYPE_NAMES[index ?? 0];
  if (!useFaction || name === undefined) return (own ?? WHITE).slice(0, 3);
  if (!colors[name])
    throw new Error(`a light of the faction colour ${name}, which the faction lacks`);
  return colors[name];
}

function switched(listener) {
  if (sent === IN_SPACE) return undefined;
  const name = listener.variableName ?? '';
  const at = (value) => (listener.invertReceivedValue ? value < 1 : value > 0);
  return at(IN_SPACE[name]) === at(sent[name]) ? undefined : at(sent[name]);
}

function levelOf(modifier, forced) {
  if (modifier.activationOverLifetime) throw new Error('a light that changes over its life');
  const set = [COLOR, NOISE].includes(modifier.class) ? forced : undefined;
  const on = modifier.class === LISTENER ? heard(modifier) : (set ?? modifier.active !== false);
  if (!on) return 0;
  if (modifier.class !== FORMULA) return modifier.attributeMultiplier ?? 1;
  if ((modifier.expressionInputs ?? []).length > 0) throw new Error('a light steered by a curve');
  return evaluate(modifier.expression ?? '0', REST);
}

function tinted(color, modifier, strength, colors) {
  if (strength <= 0) return color;
  const toward = colorOf(
    modifier.blendColor,
    modifier.useFactionColor,
    modifier.factionColor,
    colors
  );
  const blend = strength * (modifier.blendValue ?? 1);
  const thin = Math.max(0, 1 + strength * ((modifier.saturationMultiplier ?? 1) - 1));
  const gain = 1 + strength * ((modifier.brightnessMultiplier ?? 1) - 1);
  const mixed = color.map((value, i) => value + (toward[i] - value) * blend);
  const grey = mixed.reduce((sum, value, i) => sum + value * LUMA[i], 0);
  return mixed.map((value) => clamped((grey + (value - grey) * thin) * gain));
}

function viewFade(modifier, strength, colors) {
  const plain =
    !modifier.useCameraDistance &&
    !modifier.useCameraLookAt &&
    modifier.useCameraPlacement &&
    !modifier.overwritePosition &&
    !modifier.overwriteObjectDirection &&
    (modifier.minimumActivation ?? 0) === 0 &&
    (modifier.maximumActivation ?? 1) === 1 &&
    (modifier.placementIntensity ?? 1) === 1;
  const inner = (modifier.attributeModifiers ?? []).filter(
    (child) => child.class !== NOISE || (child.noiseAmplitude ?? 0) !== 0
  );
  const [fade] = inner;
  const depth = strength * levelOf(modifier);
  if (depth <= 0) return null;
  if (!plain || inner.length !== 1 || fade.class !== COLOR) throw unseen();
  const reach = clamped(depth * levelOf(fade));
  if (reach <= 0) return null;
  if ((fade.brightnessMultiplier ?? 1) !== 0 || (fade.saturationMultiplier ?? 1) !== 1)
    throw unseen();
  return {
    toward: colorOf(fade.blendColor, fade.useFactionColor, fade.factionColor, colors),
    blend: clamped(reach * (fade.blendValue ?? 1)),
    reach,
    facing: modifier.inversePlacementFormula === true,
  };
}

function settled(color, modifiers, colors, strength = 1, forced = undefined) {
  let now = color;
  let fade = null;
  for (const modifier of modifiers ?? []) {
    if (modifier.unread) throw new Error('a light with a part that is not read');
    if (modifier.class === COLOR)
      now = tinted(now, modifier, strength * levelOf(modifier, forced), colors);
    else if (modifier.class === NOISE) {
      if ((modifier.noiseAmplitude ?? 0) * strength * levelOf(modifier, forced) > 0)
        throw new Error('a light that flickers');
    } else if (modifier.class === CAMERA) {
      const found = viewFade(modifier, strength, colors);
      if (found && fade) throw unseen();
      fade = found ?? fade;
    } else {
      const passed = forced === undefined ? undefined : forced && modifier.active !== false;
      const inner = settled(
        now,
        modifier.attributeModifiers,
        colors,
        strength * levelOf(modifier),
        (modifier.class === LISTENER ? switched(modifier) : undefined) ?? passed
      );
      if (inner.fade && fade) throw unseen();
      now = inner.color;
      fade = inner.fade ?? fade;
    }
  }
  return { color: now, fade };
}

function placements(set, locatorSets, frame, states, parts, part) {
  const method = set.distribution;
  if (!method || method.unread) throw new Error('a light set placed in a way that is not read');
  if ([...(method.spawnModifiers ?? []), ...(method.lifetimeModifiers ?? [])].length > 0)
    throw new Error('a light set whose lights come and go');
  if ((method.spawnTriggers ?? []).some((trigger) => trigger?.class !== BURST))
    throw new Error('a light set whose lights come and go');
  const found = (method.placementGenerators ?? []).flatMap((source) => {
    if (source?.class === OWN_LOCATORS) return source.locators ?? [];
    if (source?.class !== PARENT_LOCATORS)
      throw new Error('a light set placed in a way that is not read');
    return locatorSets
      .filter((locators) => locators.name === source.locatorSetName)
      .flatMap((locators) => locators.locators);
  });
  const shipFrame = onShipFrame(frame);
  const partOf = (place) => {
    if (!rides(place.boneIndex, states)) return part;
    const own = shipFrame ? (parts?.[place.boneIndex] ?? 0) : 0;
    return own > 0 && (part === 0 || part === own) ? own : null;
  };
  const kept = found.map((place) => ({ place, part: partOf(place) }));
  const still = kept.filter((placed) => placed.part !== null);
  return {
    onBones: found.length - still.length,
    places: still.map(({ place, part: rode }) => ({
      scale: place.scaling ?? UNIT,
      turned: multiply(compose(UNIT, place.rotation, place.position ?? ORIGIN), frame),
      rotation: place.rotation,
      frame,
      ...(rode > 0 ? { part: rode } : {}),
    })),
  };
}

function flareOf(quad, color, fade, place) {
  const [width, height] = [0, 1].map(
    (axis) =>
      (quad.staticQuadScale?.[axis] ?? 1) * place.scale[axis] * lengthOf(rowOf(place.turned, axis))
  );
  const brightness = quad.brightness ?? 1;
  return {
    at: moved(quad.staticOffsetTranslation ?? ORIGIN, place.turned),
    size: [width, height],
    light: color.map((value) => value * brightness),
    aim: unit(rowOf(place.turned, 1)),
    fade: fade && { ...fade, toward: fade.toward.map((value) => value * brightness) },
    ...riding(place),
  };
}

const riding = (place) => (place.part ? { part: place.part } : {});

function lampOf(group, color, place) {
  const turned = multiply(
    multiply(compose(UNIT, place.rotation), compose(UNIT, group.staticOffsetRotation)),
    place.frame
  );
  const widest = Math.max(...[0, 1, 2].map((row) => lengthOf(rowOf(place.frame, row))));
  const lit = shining({
    color,
    brightness: group.brightness ?? 1,
    radius: (group.radius ?? 0) * Math.max(...place.scale) * widest,
  });
  const spread =
    group.class === SPOT_LAMP
      ? [group.outerAngle ?? 0, group.innerAngle ?? 0].map((angle) => Math.cos(angle * DEGREE))
      : [0, 0];
  return {
    at: moved(group.staticOffsetTranslation ?? ORIGIN, place.turned),
    ...lit,
    aim: unit(rowOf(turned, 1)),
    spread,
    ...riding(place),
  };
}

function beamOf(group, color, place) {
  const mesh = group.mesh;
  const [area, ...more] = mesh?.additiveAreas ?? [];
  if (!area || more.length > 0 || area.effect?.effectFilePath !== BEAM_SHADER)
    throw new Error('a light beam drawn by a shader that is not read');
  if (group.rotationConstraint !== TURNS_TO_EYE || group.shaderParamColorName !== 'DiffuseColor')
    throw new Error('a light beam that does not turn to the eye');
  const scale = (group.staticOffsetScale ?? UNIT).map((value, axis) => value * place.scale[axis]);
  const local = compose(scale, group.staticOffsetRotation, group.staticOffsetTranslation);
  return {
    ...uberLayer(area, area.effect, BEAM_OPTIONS),
    mesh: mesh.geometryResPath,
    color,
    facing: true,
    frame: multiply(local, place.turned),
    ...riding(place),
  };
}

function drawnGroups(groups, shared, colors, out, places) {
  for (const group of groups ?? []) {
    if (!group || hidden(group)) continue;
    try {
      if (group.unread) throw new Error('a light of a kind that is not read');
      const own = shared && !group.useFactionColor ? shared : group.customColor;
      const base = colorOf(own, group.useFactionColor, group.factionColor, colors);
      const { color, fade } = settled(base, group.attributeModifiers, colors);
      if (group.class === SHARE) {
        if (fade) throw unseen();
        drawnGroups(group.lightGroups, color, colors, out, places);
      } else if (LAMPS.includes(group.class)) {
        if (fade) throw unseen();
        if (group.lightProfilePath) out.skipped.add('the light profile of a lamp');
        const lamps = places.map((place) => lampOf(group, color, place));
        if (!dark(color)) out.lamps.push(...lamps.filter((lamp) => lamp.radius > 0));
      } else if (group.class === QUAD) {
        if (group.effect?.effectFilePath !== FLARE || group.softQuad)
          throw new Error('a flare drawn by a shader that is not read');
        if (!dark(color) && (group.brightness ?? 1) > 0)
          out.flares.push(...places.map((place) => flareOf(group, color, fade, place)));
      } else if (group.class === BEAM) {
        if (fade) throw unseen();
        if (!dark(color)) out.beams.push(...places.map((place) => beamOf(group, color, place)));
      } else throw new Error(`a light of the kind ${group.class}`);
    } catch (error) {
      out.skipped.add(error.message);
    }
  }
}

const partsOf = (root) => everyNode(root, (node) => (node.objects ?? []).filter(Boolean));
const modifiersOf = (group) =>
  everyNode(group, (node) =>
    [...(node.lightGroups ?? []), ...(node.attributeModifiers ?? [])].filter(Boolean)
  );

function steeredParts(root) {
  const sets = partsOf(root)
    .flatMap((node) => node.curveSets ?? [])
    .filter(Boolean);
  const bindings = sets.flatMap((set) => set.bindings ?? []).filter(Boolean);
  return {
    blind: sets.some((set) => set.unread) || bindings.some((binding) => binding.unread),
    steered: new Set(bindings.map((binding) => binding.destinationObject)),
  };
}

export function restSmartLights(
  root,
  placement = {},
  locatorSets = [],
  colors = {},
  states,
  parts,
  warping = false
) {
  sent = warping ? IN_WARP : IN_SPACE;
  try {
    return settledSmartLights(root, placement, locatorSets, colors, states, parts);
  } finally {
    sent = IN_SPACE;
  }
}

function settledSmartLights(root, placement, locatorSets, colors, states, parts) {
  const out = { flares: [], beams: [], lamps: [], skipped: new Set() };
  const { blind, steered } = steeredParts(root);
  const placed = {
    ...root,
    scaling: placement.scaling,
    rotation: placement.rotation,
    translation: placement.translation,
    useSRT: true,
  };
  const walk = (node, parent, carried = 0) => {
    if (hidden(node) || node.unread) return;
    const local =
      node.useSRT === false
        ? (node.localTransform ?? IDENTITY)
        : compose(node.scaling, node.rotation, node.translation);
    const frame = multiply(local, parent);
    const { part } = rideOf(node, states, parts, carried, frame);
    const turns = part === null || ridden(node, states).length > 0;
    if (node.class === SMART_LIGHT_SET) {
      try {
        if (turns) throw new Error('a light set on a part that turns');
        if (
          blind ||
          modifiersOf({ lightGroups: node.lightGroups }).some((group) => steered.has(group))
        )
          throw new Error('a light set driven by a curve');
        const { places, onBones } = placements(node, locatorSets, frame, states, parts, part);
        if (onBones > 0) out.skipped.add('the lights on a moving part');
        if (places.length > 0) drawnGroups(node.lightGroups, null, colors, out, places);
      } catch (error) {
        out.skipped.add(error.message);
      }
      return;
    }
    if (turns) return;
    for (const child of node.objects ?? []) if (child) walk(child, frame, part);
  };
  walk(placed, IDENTITY);
  return { ...out, skipped: [...out.skipped] };
}

const brightest = (flare) => Math.max(...flare.light) * flare.size[0] * flare.size[1];
const longest = (beam) => lengthOf(rowOf(beam.frame, 1));

function flareRow(row, { aim, fade, part }) {
  const ridden = part ? [part] : [];
  if (!fade) return [...row, 0, 0, 0, 0, 0, 0, 0, 0, ...ridden];
  return [
    ...row,
    ...aim.map(round4),
    round4(fade.facing ? fade.reach : -fade.reach),
    ...fade.toward.map(round4),
    round4(fade.blend),
    ...ridden,
  ];
}

export function smartLightEntry(
  found,
  meshes,
  files,
  centre,
  size,
  room = EFFECT_VERTEX_CAP,
  caps = CAPS
) {
  const ranked = found.flares.toSorted((a, b) => brightest(b) - brightest(a));
  const ordered = found.beams.toSorted((a, b) => longest(b) - longest(a));
  const flares = ranked.slice(0, caps.flares);
  const capped = ordered.slice(0, caps.beams);
  let beams = capped;
  const made = () => effectEntry({ layers: beams, flares }, meshes, files, centre, size);
  let { entry, lost } = made();
  while (beams.length > 0 && entryVertices(entry) > room) {
    beams = beams.slice(0, -1);
    ({ entry } = made());
  }
  return {
    lost: beams.length === capped.length ? lost : 0,
    crowded: capped.length - beams.length,
    dropped: found.flares.length - flares.length + found.beams.length - capped.length,
    entry: { ...entry, flares: entry.flares.map((row, i) => flareRow(row, flares[i])) },
    past: { flares: ranked.slice(caps.flares), beams: ordered.slice(caps.beams) },
  };
}

export async function pickSmartLights({
  reader,
  picks,
  types,
  factionGroups,
  factionColors,
  bones = {},
  parts = {},
}) {
  const picked = {};
  const inWarp = {};
  const lamps = {};
  const riders = {};
  const left = new Map();
  const refused = new Map();
  const wide = { flares: 0, hulls: new Set() };
  const note = (what, hull, notes = left) =>
    notes.set(what, (notes.get(what) ?? new Set()).add(hull));
  for (const [hull, { sets, locatorSets, centre, size }] of Object.entries(picks)) {
    const factions = new Set(types.filter(([name]) => name === hull).map(([, faction]) => faction));
    for (const faction of factions) {
      const colors = factionColors[faction];
      const groups = factionGroups[faction] ?? [];
      const found = { flares: [], beams: [], lamps: [] };
      const warped = { flares: [], beams: [] };
      for (const set of sets) {
        if (!groups.includes(set.visibilityGroup)) continue;
        if (set.unreadable) {
          note('a child set could not be read', hull, refused);
          continue;
        }
        for (const item of set.items) {
          try {
            const part = await reader.smartLights(
              item,
              locatorSets,
              colors ?? {},
              bones[hull],
              parts[hull]
            );
            const drawn = part.flares.length + part.beams.length + part.lamps.length;
            if (drawn > 0 && !colors) throw new Error(`the faction ${faction} has no colours`);
            found.flares.push(...part.flares);
            found.beams.push(...part.beams);
            found.lamps.push(...part.lamps);
            warped.flares.push(...(part.warp ?? part).flares);
            warped.beams.push(...(part.warp ?? part).beams);
            for (const reason of part.skipped) note(reason, hull);
          } catch (error) {
            note(error.message, hull, refused);
          }
        }
      }
      const widest = WIDEST_FLARE * size;
      const narrowed = (flare) => {
        const width = Math.max(...flare.size);
        if (width <= widest) return flare;
        return { ...flare, size: flare.size.map((side) => (side * widest) / width) };
      };
      found.flares = found.flares.map((flare) => {
        if (Math.max(...flare.size) > widest) {
          wide.flares += 1;
          wide.hulls.add(hull);
        }
        return narrowed(flare);
      });
      const still = (light) => !light.part;
      const warp = {
        flares: warped.flares.filter(still).map(narrowed),
        beams: warped.beams.filter(still),
      };
      const riding = { flares: [], beams: [], lamps: [] };
      for (const list of ['flares', 'beams', 'lamps']) {
        riding[list] = found[list].filter((light) => light.part);
        found[list] = found[list].filter((light) => !light.part);
      }
      if (riding.flares.length + riding.beams.length + riding.lamps.length > 0)
        (riders[hull] ??= {})[faction] = riding;
      if (found.lamps.length > 0) (lamps[hull] ??= {})[faction] = found.lamps;
      if (found.flares.length + found.beams.length > 0)
        (picked[hull] ??= { centre, size, factions: {} }).factions[faction] = found;
      const atRest = { flares: found.flares, beams: found.beams };
      if (JSON.stringify(warp) !== JSON.stringify(atRest))
        (inWarp[hull] ??= { centre, size, factions: {} }).factions[faction] = warp;
    }
  }
  const lines = (notes, word) => [...notes].map(([what, names]) => word(listed([...names]), what));
  return {
    picked,
    inWarp,
    lamps,
    riders,
    problems: [
      ...lines(left, (hulls, what) => `smart lights drawn without ${what} on ${hulls}`),
      ...(wide.flares > 0
        ? [
            `smart lights drawn with ${wide.flares} flares narrowed to ${WIDEST_FLARE} of the hull on ${listed([...wide.hulls])}`,
          ]
        : []),
      ...lines(refused, (hulls, why) => `smart lights not drawn on ${hulls}: ${why}`),
    ],
  };
}

export function smartLightMeshes(picked) {
  const beams = Object.values(picked).flatMap((pick) =>
    Object.values(pick.factions).flatMap((found) => found.beams)
  );
  return {
    meshes: [...new Set(beams.map((beam) => beam.mesh))],
    textures: [...new Set(beams.flatMap((beam) => beam.maps))],
  };
}

export function smartLightEntries(picked, meshes, files, carried = {}, carriedMore = {}) {
  const smartLights = {};
  const more = {};
  const beamVertices = {};
  const problems = [];
  for (const [hull, { centre, size, factions }] of Object.entries(picked)) {
    for (const [faction, found] of Object.entries(factions)) {
      const key = `${hull}__${faction}`;
      const room = EFFECT_VERTEX_CAP - (carried[key] ?? 0);
      const made = smartLightEntry(found, meshes, files, centre, size, room);
      const { entry, lost, crowded, past } = made;
      const extra = smartLightEntry(
        past,
        meshes,
        files,
        centre,
        size,
        MORE_VERTEX_CAP - (carriedMore[key] ?? 0),
        MORE_CAPS
      );
      if (extra.entry.layers.length + extra.entry.flares.length > 0) more[key] = extra.entry;
      const dropped = extra.dropped + extra.crowded;
      if (lost > 0)
        problems.push(`${hull}: ${lost} light beams lack a mesh or a texture, so are not drawn`);
      if (dropped > 0)
        problems.push(`${hull}: ${dropped} smart lights past the most a hull may carry`);
      if (crowded > 0)
        problems.push(
          `${hull}: ${crowded} light beams are left out, past the ${EFFECT_VERTEX_CAP} vertices a hull may carry`
        );
      if (entry.layers.length + entry.flares.length > 0)
        (smartLights[hull] ??= {})[faction] = entry;
      beamVertices[`${hull}__${faction}`] = entryVertices(entry);
    }
  }
  return { smartLights, more, carried: beamVertices, problems };
}

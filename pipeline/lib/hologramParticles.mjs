import {
  AT_REST,
  compose,
  curveValue,
  hidden,
  multiply,
  restActions,
  rowOf,
  sourceAt,
  write,
} from "./hologramEffects.mjs";
import { evaluate } from "./hologramExpression.mjs";

export const PARTICLE_SYSTEM = "EveChildParticleSystem";
const PROPAGATOR = "EveChildEffectPropagator";
const INSTANCES = "EveChildInstanceContainer";
const SAMPLES = 32;
const CURVE_SAMPLES = 256;
const MAX_PASSES = 16;
const CYCLE = 3;
const INHERITED = "EveChildInheritProperties";
const MIXER = "Tr2CurveColorMixer";
const MIXER_COLOURS = ["color1", "color2"];
const STEADY = 1e-3;
const WARP_STATE = /warp/i;
const WARP_TERM = /^IsWarping(\s*!=\s*0|\s*==\s*1)?$/;
const AREAS = [
  "transparentAreas",
  "additiveAreas",
  "distortionAreas",
  "opaqueAreas",
  "decalAreas",
];
const ELEMENTS = ["lifetime", "position", "velocity", "mass"];
const FLAME_MAP = /\/fire\/|flame|firetile|fireshape/i;
const FOG_MAP = /smoke|cloud|fog|mist|steam|dust/i;
const FLAME_NAME = /fire|flame|burn|ember|afterburn/i;
const FOG_NAME = /smoke|fog|cloud|mist|steam|vapou?r|gas|dust|haze/i;

const DEFAULTS = {
  Tr2DynamicEmitter: { rate: 0 },
  Tr2GpuUniqueEmitter: {
    rate: 0,
    minLifeTime: 0,
    maxLifeTime: 0,
    sizes: [0, 0, 0],
  },
  Tr2SphereShapeAttributeGenerator: {
    position: [0, 0, 0],
    rotation: [0, 0, 0, 1],
    minRadius: 0,
    maxRadius: 0,
    minPhi: 0,
    maxPhi: 360,
    minTheta: 0,
    maxTheta: 360,
    minSpeed: 0,
    maxSpeed: 0,
    parentVelocityFactor: 1,
  },
  Tr2RandomUniformAttributeGenerator: {
    elementType: 4,
    minRange: [0, 0, 0, 0],
    maxRange: [0, 0, 0, 0],
  },
  Tr2RandomIntegerAttributeGenerator: {
    elementType: 4,
    minRange: [0, 0, 0, 0],
    maxRange: [0, 0, 0, 0],
  },
  Tr2ParticleElementDeclaration: {
    elementType: 4,
    dimension: 1,
    usageIndex: 0,
    usedByGPU: true,
  },
  Tr2ParticleDragForce: { drag: 0.1 },
  Tr2ParticleFluidDragForce: { drag: 0.1 },
  Tr2ParticleAttractorForce: { magnitude: 0, position: [0, 0, 0] },
  Tr2ParticleTurbulenceForce: {
    noiseLevel: 3,
    noiseRatio: 0.5,
    amplitude: [1, 1, 1],
    frequency: [1, 1, 1, 1],
  },
};

export const childrenOf = (node) => [
  ...(node.objects ?? []),
  ...(node.class === PROPAGATOR && node.effect ? [node.effect] : []),
  ...(node.class === INSTANCES && node.source ? [node.source] : []),
];

export function withDefaults(object) {
  if (!object || typeof object !== "object") return object;
  const { class: name, ...own } = object;
  return { class: name, ...DEFAULTS[name], ...own };
}

const isWarpCondition = (condition = "") =>
  condition.split("&&").some((term) => WARP_TERM.test(term.trim()));

function warpStates(controller) {
  return (controller.stateMachines ?? []).flatMap((machine) => {
    const entered = new Set(
      (machine.states ?? []).flatMap((state) =>
        (state.transitions ?? [])
          .filter((t) => isWarpCondition(t.condition))
          .map((t) => t.name),
      ),
    );
    return (machine.states ?? []).filter(
      (state) => WARP_STATE.test(state.name ?? "") || entered.has(state.name),
    );
  });
}

export function warpPlays(controller) {
  return warpStates(controller).flatMap((state) =>
    (state.actions ?? []).filter(
      (action) => action.class === "Tr2ActionPlayCurveSet",
    ),
  );
}

function resolve(owner, path = "") {
  if (!path.startsWith("Owner")) return null;
  let node = owner;
  for (const [, list, name] of path.matchAll(/\.(\w+)\["([^"]*)"\]/g)) {
    node = (node?.[list] ?? []).find((child) => child?.name === name);
    if (!node) return null;
  }
  return node;
}

export const targetOf = (action, owner) =>
  action.destination ?? resolve(owner, action.path);

function controlOf(nodes, played, hullWarpPlays, rangesLoop, held) {
  const plays = [...played];
  const animated = new Map();
  const assigned = [];
  const warp = {
    plays: [...hullWarpPlays],
    sets: new Set(),
    targets: new Set(),
  };
  for (const owner of nodes) {
    for (const controller of owner.controllers ?? []) {
      for (const { action, variables } of restActions(controller, held)) {
        if (action.class === "Tr2ActionPlayCurveSet") plays.push(action);
        if (action.class === "Tr2ActionSetValue") {
          const target = targetOf(action, owner);
          try {
            const value = evaluate(action.value ?? "", {
              variables,
              functions: AT_REST,
            });
            if (target && action.attribute)
              assigned.push({ target, attribute: action.attribute, value });
          } catch {
            continue;
          }
        }
        if (action.class === "Tr2ActionAnimateCurveSet" && action.curveSet) {
          try {
            animated.set(
              action.curveSet,
              evaluate(action.value ?? "", { variables, functions: AT_REST }),
            );
          } catch (error) {
            animated.set(action.curveSet, error);
          }
        }
      }
      for (const state of warpStates(controller))
        for (const action of state.actions ?? []) {
          if (action.class === "Tr2ActionPlayCurveSet") warp.plays.push(action);
          if (action.class === "Tr2ActionAnimateCurveSet" && action.curveSet)
            warp.sets.add(action.curveSet);
          const target =
            action.class === "Tr2ActionSetValue" && targetOf(action, owner);
          if (target) warp.targets.add(target);
        }
      for (const machine of controller.stateMachines ?? [])
        for (const state of machine.states ?? [])
          for (const action of state.actions ?? [])
            if (
              action.class === "Tr2ActionAnimateCurveSet" &&
              /IsWarping/.test(action.value ?? "")
            )
              if (action.curveSet) warp.sets.add(action.curveSet);
    }
  }
  return { plays, animated, assigned, warp, rangesLoop };
}

function ranges(set, plays) {
  return plays
    .filter((play) => play.curveSetName === set.name)
    .map((play) => {
      if (!play.rangeName) return [0, Infinity];
      const range = (set.ranges ?? []).find(
        (other) => other.name === play.rangeName,
      );
      return range ? [range.startTime ?? 0, range.endTime ?? 0] : null;
    })
    .filter(Boolean);
}

function restPlay(set, control) {
  if (control.animated.has(set)) {
    const time = control.animated.get(set);
    if (time instanceof Error) throw time;
    return { from: time, to: time, looped: false };
  }
  const play = control.plays.find((action) => action.curveSetName === set.name);
  const range = (set.ranges ?? []).find(
    (other) => other.name === play?.rangeName,
  );
  if (range)
    return {
      from: range.startTime ?? 0,
      to: range.endTime ?? 0,
      looped: range.looped === true || control.rangesLoop,
    };
  if (play || set.playOnLoad !== false)
    return { from: 0, to: Infinity, looped: false };
  return null;
}

function endOf(source, to) {
  const last = Math.max(
    0,
    ...[source, source.x, source.y, source.z].flatMap(
      (curve) => curve?.keys?.at(-1)?.time ?? [],
    ),
  );
  return Number.isFinite(to) ? to : last;
}

function closes(binding, end) {
  const at = (time) => [sourceAt(binding, time)].flat()[0];
  const [first, last] = [0, end].map(at);
  const values = Array.from(
    { length: 65 },
    (_, i) => at((end * i) / 64),
  );
  return (
    Math.abs(first - last) <= STEADY &&
    Math.max(...values) - Math.min(...values) > STEADY
  );
}

function sampled(binding, { from, to, looped }, samples = SAMPLES) {
  const source = binding.sourceObject;
  if (!source || source.class === INHERITED)
    throw new Error(`a rate taken from ${source?.class ?? "nothing"}`);
  const end = endOf(source, to);
  const cycles =
    looped || source.extrapolationAfter === CYCLE || closes(binding, end);
  const times = cycles
    ? Array.from(
        { length: samples + 1 },
        (_, i) => from + ((end - from) * i) / samples,
      )
    : [end];
  return times.map(
    (time) =>
      [sourceAt(binding, time)].flat()[0] * (binding.scale ?? 1) +
      (binding.offset?.[0] ?? 0),
  );
}

function verdict(values, writers) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const why =
    writers > 1
      ? `${writers} curves write its rate at rest; the last is taken`
      : null;
  if (high <= STEADY)
    return {
      state: "off",
      why: why ?? "its rate curve is at 0 at rest",
      rate: 0,
    };
  if (high - low <= STEADY) return { state: "steady", why, rate: high };
  return { state: "bursts", why, rate: [low, high] };
}

function settle(bindings, control) {
  const active = bindings.flatMap(({ binding, set }) => {
    let play = null;
    try {
      play = restPlay(set, control);
    } catch {
      return [];
    }
    const time =
      play && (play.looped || !Number.isFinite(play.to) ? play.from : play.to);
    const usable =
      typeof time === "number" && binding.sourceObject?.class !== INHERITED;
    return usable ? [{ binding, time }] : [];
  });
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const changed = active.filter(({ binding, time }) => {
      try {
        const value = sourceAt(binding, time);
        const {
          destinationObject,
          destinationAttribute = "",
          scale = 1,
        } = binding;
        return write(
          destinationObject,
          destinationAttribute,
          value,
          scale,
          binding.offset ?? [0, 0, 0, 0],
        );
      } catch {
        return false;
      }
    });
    if (changed.length === 0) return;
  }
}

function playsAtRest(set, control) {
  try {
    return restPlay(set, control) !== null;
  } catch {
    return false;
  }
}

function restValues({ binding, set }, control) {
  const play = restPlay(set, control);
  return play
    ? {
        values: sampled(binding, play),
        curve: () => ({
          period: endOf(binding.sourceObject, play.to) - play.from,
          once: !(play.looped || binding.sourceObject.extrapolationAfter === CYCLE),
          values: sampled(binding, play, CURVE_SAMPLES),
        }),
      }
    : null;
}

const steering = (bindings, target, attribute) =>
  bindings.filter(
    ({ binding }) =>
      binding.destinationObject === target &&
      binding.destinationAttribute === attribute,
  );

function rateAtRest(emitter, bindings, control) {
  const curves = steering(bindings, emitter, "rate");
  if (curves.length === 0) {
    const rate = emitter.rate ?? 0;
    return rate > 0
      ? { state: "unsteered", rate }
      : { state: "off", why: "rate 0, no curve", rate: 0 };
  }
  try {
    const played = curves
      .map((curve) => restValues(curve, control))
      .filter(Boolean);
    if (played.length > 0) {
      const { values, curve } = played.at(-1);
      const made = verdict(values, played.length);
      return made.state === "bursts" ? { ...made, curve: curve() } : made;
    }
  } catch (error) {
    return { state: "unknown", why: error.message };
  }
  const stored = emitter.rate ?? 0;
  const why = "its rate curve set is not played at rest";
  return stored > 0
    ? {
        state: "unsteered",
        why: `${why}; the stored rate stands`,
        rate: stored,
      }
    : { state: "off", why, rate: 0 };
}

const WARP_LOOP = /^warp(loop)?$/i;

function warpLoop(set, plays) {
  const loops = plays.filter((play) => WARP_LOOP.test(play.rangeName ?? ""));
  const held = ranges(set, loops);
  return held.length > 0 ? held : ranges(set, plays);
}

function rateInWarp(emitter, bindings, control) {
  const curves = steering(bindings, emitter, "rate");
  const warped = curves.filter(
    ({ set }) => warpLoop(set, control.warp.plays).length > 0,
  );
  if (curves.some(({ set }) => control.warp.sets.has(set))) return null;
  if (warped.length === 0)
    return highest(rateAtRest(emitter, bindings, control).rate);
  const { binding, set } = warped.at(-1);
  try {
    return Math.max(
      0,
      ...warpLoop(set, control.warp.plays).flatMap(([from, to]) =>
        sampled(binding, { from, to, looped: true }),
      ),
    );
  } catch {
    return null;
  }
}

function hiddenInWarp(node, bindings, control) {
  for (const { binding, set } of steering(bindings, node, "display"))
    for (const [from, to] of warpLoop(set, control.warp.plays)) {
      try {
        if (Math.max(...sampled(binding, { from, to, looped: true })) <= 0)
          return true;
      } catch {
        continue;
      }
    }
  return false;
}

function shownAtRest(node, bindings, control) {
  try {
    for (const curve of steering(bindings, node, "display")) {
      const played = restValues(curve, control);
      if (played) return played.values[0] > 0;
    }
  } catch {
    return !hidden(node);
  }
  return !hidden(node);
}

const highest = (rate) => Math.max(0, ...[rate ?? 0].flat());

function warpChange(related, bindings, control, rises) {
  if (rises && [...control.warp.targets].some((target) => related.has(target)))
    return "a warp state sets it";
  for (const { binding, set } of bindings) {
    const target = binding.destinationObject;
    const attribute = binding.destinationAttribute;
    if (
      !related.has(target) ||
      (attribute !== "rate" && attribute !== "display")
    )
      continue;
    if (rises && control.warp.sets.has(set))
      return `${set.name} follows IsWarping`;
    const atRest =
      attribute === "rate"
        ? highest(rateAtRest(target, bindings, control).rate)
        : Number(shownAtRest(target, bindings, control));
    if (!rises && atRest <= STEADY) continue;
    for (const [from, to] of ranges(set, control.warp.plays)) {
      try {
        const values = sampled(binding, { from, to, looped: true });
        if (rises && Math.max(...values) > atRest + STEADY)
          return `${set.name} ${attribute === "rate" ? "emits" : "shows it"} in warp`;
        if (!rises && Math.max(...values) < atRest - STEADY)
          return `${set.name} ${attribute === "rate" ? "stops" : "hides it"} in warp`;
      } catch {
        if (rises) return `${set.name} is played in warp`;
      }
    }
  }
  return null;
}

const STATE_ORDER = ["steady", "bursts", "unsteered", "unknown", "off"];

const mapsOf = (effect) =>
  Object.fromEntries(
    (effect?.resources ?? []).map(({ name, resourcePath }) => [
      name,
      resourcePath,
    ]),
  );

const valuesOf = (effect) =>
  Object.fromEntries(
    [...(effect?.constParameters ?? []), ...(effect?.parameters ?? [])].map(
      ({ name, value }) => [name, value],
    ),
  );

const inheritsOf = (effect, inherited) =>
  Object.fromEntries(
    [...(effect?.constParameters ?? []), ...(effect?.parameters ?? [])].flatMap(
      (parameter) => {
        const colour = inherited.get(parameter);
        return colour ? [[parameter.name, colour]] : [];
      },
    ),
  );

export function drawsOf(system, inherited = new Map()) {
  const mesh = system.mesh;
  if (!mesh) return [];
  return AREAS.flatMap((list) =>
    (mesh[list] ?? []).map((area) => ({
      area: list,
      shader: area.effect?.effectFilePath ?? null,
      options: Object.fromEntries(area.effect?.options ?? []),
      parameters: valuesOf(area.effect),
      inherits: inheritsOf(area.effect, inherited),
      textures: mapsOf(area.effect),
      geometry: mesh.geometryResPath ?? null,
    })),
  );
}

export function particleKind(system, names) {
  const draws = drawsOf(system);
  if (
    draws.length > 0 &&
    draws.every(({ shader }) => /distortion/i.test(shader ?? ""))
  )
    return { kind: "distortion", why: "a distortion shader" };
  const maps = draws.flatMap(({ textures }) => Object.values(textures));
  const flame = maps.find((path) => FLAME_MAP.test(path));
  if (flame) return { kind: "flame", why: flame };
  const fog = maps.find((path) => FOG_MAP.test(path));
  if (fog) return { kind: "fog", why: fog };
  const named = names.filter(Boolean).join(" ");
  if (FLAME_NAME.test(named))
    return { kind: "flame", why: `named ${named.match(FLAME_NAME)[0]}` };
  if (FOG_NAME.test(named))
    return { kind: "fog", why: `named ${named.match(FOG_NAME)[0]}` };
  return { kind: "other", why: maps[0] ?? "no texture or telling name" };
}

function systemSettings(system, inherited) {
  return {
    systems: (system.particleSystems ?? []).map((ps) => ({
      name: ps.name ?? null,
      maxParticleCount: ps.maxParticleCount ?? 0,
      requiresSorting: ps.requiresSorting ?? false,
      elements: (ps.elements ?? []).map((element) => {
        const { elementType, customName, dimension } = withDefaults(element);
        return ELEMENTS[elementType] ?? `${customName}/${dimension}`;
      }),
      customs: (ps.elements ?? [])
        .map(withDefaults)
        .filter((element) => element.elementType === 4)
        .map(({ usageIndex, customName }) => [usageIndex, customName]),
      forces: (ps.forces ?? []).map(withDefaults),
      onDeath: ps.emitParticleOnDeathEmitter?.class ?? null,
      duringLife: ps.emitParticleDuringLifeEmitter?.class ?? null,
    })),
    emitters: (system.particleEmitters ?? []).map((emitter) => {
      const full = withDefaults(emitter);
      if (emitter.class !== "Tr2DynamicEmitter") return full;
      return {
        class: full.class,
        name: full.name ?? null,
        rate: full.rate,
        particleSystem: emitter.particleSystem?.name ?? null,
        generators: (emitter.generators ?? []).map(withDefaults),
      };
    }),
    draws: drawsOf(system, inherited),
  };
}

export function surveyEffect(
  root,
  { played = [], warpPlayed = [], placement = null, rangesLoop = false, held } = {},
) {
  const found = [];
  const placed = (node, frame) => {
    const srt = node === root && placement ? placement : node;
    const local =
      srt.useSRT === false
        ? (srt.localTransform ?? compose())
        : compose(srt.scaling, srt.rotation, srt.translation);
    return multiply(local, frame);
  };
  const visit = (node, path, frame) => {
    const world = placed(node, frame);
    const here = [...path, node];
    if (node.class === PARTICLE_SYSTEM)
      found.push({ system: node, path: here, world });
    for (const child of childrenOf(node)) visit(child, here, world);
  };
  visit(root, [], compose());
  const nodes = [];
  const collect = (node) => {
    nodes.push(node);
    childrenOf(node).forEach(collect);
  };
  collect(root);
  const control = controlOf(nodes, played, warpPlayed, rangesLoop, held);
  const sets = new Set([
    ...nodes.flatMap((node) => node.curveSets ?? []).filter(Boolean),
    ...control.animated.keys(),
  ]);
  const bindings = [...sets].flatMap((set) =>
    (set.bindings ?? [])
      .filter((binding) => binding.destinationObject)
      .map((binding) => ({ binding, set })),
  );
  for (const { target, attribute, value } of control.assigned)
    if (typeof value === "number")
      write(target, attribute, value, 1, [0, 0, 0, 0]);
  settle(bindings, control);
  const atRest = bindings.filter(({ set }) => playsAtRest(set, control));
  const mixerColours = new Map();
  for (const { binding } of atRest) {
    const {
      sourceObject,
      destinationObject,
      destinationAttribute = "",
    } = binding;
    if (sourceObject?.class !== INHERITED || destinationObject?.class !== MIXER)
      continue;
    if (!MIXER_COLOURS.includes(destinationAttribute)) continue;
    mixerColours.set(destinationObject, {
      ...mixerColours.get(destinationObject),
      [destinationAttribute]: binding.sourceAttribute,
    });
  }
  const colourSource = (source) => {
    if (source?.class === INHERITED) return null;
    const named = mixerColours.get(source);
    if (!named) return undefined;
    const { color1, color2, lerpValue, saturation, brightness } = source;
    return { color1, color2, lerpValue, saturation, brightness, ...named };
  };
  const inherited = new Map(
    atRest.flatMap(({ binding }) => {
      if (binding.destinationAttribute !== "value") return [];
      const mixer = colourSource(binding.sourceObject);
      if (mixer === undefined) return [];
      const colour = mixer ?? binding.sourceAttribute;
      return [[binding.destinationObject, [colour, binding.scale ?? 1]]];
    }),
  );
  return found.map(({ system, path, world }) => {
    const emitters = system.particleEmitters ?? [];
    const rates = emitters.map((emitter) =>
      rateAtRest(emitter, bindings, control),
    );
    const hidden = path.find((node) => !shownAtRest(node, bindings, control));
    const state = hidden
      ? "hidden"
      : emitters.length === 0
        ? "off"
        : STATE_ORDER.find((name) => rates.some((rate) => rate.state === name));
    const related = new Set([
      ...path,
      ...emitters,
      ...(system.particleSystems ?? []),
    ]);
    const names = [
      ...path.map((node) => node.name),
      ...emitters.map((emitter) => emitter.name),
      ...(system.particleSystems ?? []).map((ps) => ps.name),
    ];
    const propagator = path.find((node) => node.class === PROPAGATOR);
    const { kind, why: kindWhy } = particleKind(system, names);
    return {
      name: system.name ?? null,
      path: path.map((node) => node.name ?? node.class).join(" / "),
      state,
      why: hidden
        ? `${hidden.name ?? hidden.class} is hidden`
        : (rates.map((rate) => rate.why).find(Boolean) ?? null),
      rates: rates.map((rate) => rate.rate ?? null),
      rateCurves: rates.map((rate) => rate.curve ?? null),
      warpRates: emitters.map((emitter) =>
        rateInWarp(emitter, bindings, control),
      ),
      hiddenInWarp: path.some((node) => hiddenInWarp(node, bindings, control)),
      warp: warpChange(related, bindings, control, true),
      warpOff: warpChange(related, bindings, control, false),
      propagator: propagator ? (propagator.locatorSetName ?? "") : null,
      kind,
      kindWhy,
      at: rowOf(world, 3),
      frame: world,
      restFrame: path.reduce((frame, node) => placed(node, frame), compose()),
      emitterKinds: [...new Set(emitters.map((emitter) => emitter.class))],
      ...systemSettings(system, inherited),
    };
  });
}

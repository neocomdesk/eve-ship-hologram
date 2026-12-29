import { AT_REST, compose, multiply, scalarAt, sourceAt } from './hologramEffects.mjs';
import { gpuEmitter } from './hologramEmitters.mjs';
import { evaluate } from './hologramExpression.mjs';
import { childrenOf, targetOf } from './hologramParticles.mjs';
import { round4 } from './hologramSkins.mjs';

const PROPAGATOR = 'EveChildEffectPropagator';
const PARTICLES = 'EveChildParticleSystem';
const LOCAL_LOCATORS = 0;
const LOCATOR_SET = 1;
const SPHERE_CURVE = 0;
const STATE_TIME = /StateTime\(\)\s*>\s*([\d.]+)/;
const MAX_STATES = 16;
const TICK = 0.005;
const SAMPLES = 8;
export const MAX_FIRED_EMITTERS = 256;

function after(transition, variables) {
  const wait = Number(transition.condition?.match(STATE_TIME)?.[1] ?? 0);
  try {
    const functions = { ...AT_REST, StateTime: () => (wait > 0 ? wait + TICK : 0) };
    return evaluate(transition.condition ?? '', { variables, functions }) !== 0 ? wait : null;
  } catch {
    return null;
  }
}

export function idleCycle(controller, machine) {
  const variables = Object.fromEntries(
    (controller.variables ?? []).map(({ name, defaultValue }) => [name, defaultValue ?? 0])
  );
  const walked = [];
  let state = machine.startState ?? machine.states?.[0];
  let at = 0;
  while (state && walked.length < MAX_STATES) {
    const seen = walked.findIndex((step) => step.state === state);
    if (seen >= 0) {
      const period = at - walked[seen].from;
      return period > 0 ? { period, lead: walked[seen].from, steps: walked.slice(seen) } : null;
    }
    const [next] = (state.transitions ?? [])
      .map((transition) => ({ name: transition.name, wait: after(transition, variables) }))
      .filter(({ wait }) => wait !== null)
      .sort((a, b) => a.wait - b.wait);
    walked.push({ state, from: at, to: at + (next?.wait ?? 0) });
    at += next?.wait ?? 0;
    state = next && machine.states.find((other) => other.name === next.name);
  }
  return null;
}

const setsIn = (step, owner, attribute) =>
  (step.state.actions ?? [])
    .filter((action) => action.class === 'Tr2ActionSetValue' && action.attribute === attribute)
    .map((action) => ({ target: targetOf(action, owner), value: Number(action.value) }));

function shownFor({ steps, period }, owner, path, from) {
  const at = steps.findIndex((step) => step.from === from);
  const round = [...steps.slice(at), ...steps.slice(0, at)];
  return path.reduce((longest, node) => {
    let shown = node.display !== false;
    for (const step of [...steps, ...round.slice(0, 1)])
      for (const set of setsIn(step, owner, 'display'))
        if (set.target === node) shown = set.value !== 0;
    if (!shown) return 0;
    let held = 0;
    for (const step of round) {
      const hides = setsIn(step, owner, 'display').some(
        (set) => set.target === node && set.value === 0
      );
      if (hides) break;
      held += step.to - step.from;
    }
    return Math.min(longest, held);
  }, period);
}

export function reachedAt(curve, distance, radius) {
  const length = curve?.keys?.at(-1)?.time ?? 0;
  for (let time = 0; time <= length; time += TICK)
    if (distance < scalarAt(curve, time) * radius) return time;
  return null;
}

function rateWindow(binding, until) {
  const rate = (age) =>
    [sourceAt(binding, age)].flat()[0] * (binding.scale ?? 1) + (binding.offset?.[0] ?? 0);
  const end = Math.min(until, binding.sourceObject.keys?.at(-1)?.time ?? 0);
  let first = null;
  let last = null;
  for (let age = 0; age <= end; age += TICK)
    if (rate(age) > 0) {
      first ??= age;
      last = age;
    }
  if (first === null || last <= first) return null;
  const values = Array.from({ length: SAMPLES }, (_, i) =>
    Math.max(0, rate(first + ((last - first) * i) / (SAMPLES - 1)))
  );
  const peak = Math.max(...values);
  return { from: first, length: last - first, peak, values: values.map((value) => value / peak) };
}

const local = (node) =>
  node.useSRT === false
    ? (node.localTransform ?? compose())
    : compose(node.scaling, node.rotation, node.translation);

function emittersIn(source, frame) {
  const found = [];
  const visit = (node, under) => {
    if (node.display === false) return;
    const world = multiply(local(node), under);
    if (node.class === PARTICLES)
      for (const emitter of node.particleEmitters ?? []) found.push({ emitter, frame: world });
    for (const child of childrenOf(node)) visit(child, world);
  };
  visit(source, frame);
  return found;
}

const bindingsOf = (source) =>
  (source.curveSets ?? [])
    .filter((set) => set && set.playOnLoad !== false)
    .flatMap((set) => set.bindings ?? []);

function placesOf(node, { locatorSets, radius }) {
  const type = node.propagationType ?? LOCAL_LOCATORS;
  const spread = (locators) => {
    const share = node.completeness ?? 1;
    return locators.filter((_, i) => Math.floor((i + 1) * share) > Math.floor(i * share));
  };
  if (type === LOCATOR_SET) {
    const sets = locatorSets.filter((set) => set.name === node.locatorSetName);
    return { locators: spread(sets.flatMap((set) => set.locators)), reach: radius };
  }
  if (type !== LOCAL_LOCATORS) return { locators: [], reach: 0 };
  const locators = spread(node.localLocators?.locators ?? []);
  const reach = 2 * Math.max(0, ...locators.map(({ position }) => Math.hypot(...position)));
  return { locators, reach };
}

function burstsOf(node, frame, schedule, hull) {
  if ((node.triggerMethood ?? SPHERE_CURVE) !== SPHERE_CURVE) return [];
  const source = node.effect?.source;
  if (!source) return [];
  const [low, high] = [node.randScaleMin ?? 1, node.randScaleMax ?? 1];
  const scaling = (node.effectScaling ?? [1, 1, 1]).map((side) => (side * (low + high)) / 2);
  const curve = node.triggerSphereRadiusCurve;
  const length = curve?.keys?.at(-1)?.time ?? 0;
  const waits = node.replayAfterDelay ? (node.stopToClearDelay ?? 0) : 0;
  const cleared = node.skipCleanup ? Infinity : length + waits;
  const { locators, reach } = placesOf(node, hull);
  const bindings = bindingsOf(source);
  return locators.flatMap((locator) => {
    const fired = reachedAt(curve, Math.hypot(...locator.position), reach);
    if (fired === null) return [];
    const placed = multiply(compose(scaling, locator.rotation, locator.position), frame);
    const until = Math.min(schedule.shown, cleared) - fired;
    return emittersIn(source, placed).flatMap(({ emitter, frame: at }) => {
      const binding = bindings.findLast(
        (other) => other.destinationObject === emitter && other.destinationAttribute === 'rate'
      );
      const window = binding && rateWindow(binding, until);
      if (!window) return [];
      return [{ emitter, frame: at, fired: schedule.at + fired, ...window }];
    });
  });
}

export function firedEmitters(root, { locatorSets, radius, placement = null }) {
  const nodes = [];
  const visit = (node, path, under) => {
    const srt = node === root && placement ? placement : node;
    const frame = multiply(local(srt), under);
    const here = [...path, node];
    nodes.push({ node, path: here, frame });
    for (const child of node.class === PROPAGATOR ? [] : childrenOf(node))
      visit(child, here, frame);
  };
  visit(root, [], compose());
  return nodes.flatMap(({ node: owner }) =>
    (owner.controllers ?? []).flatMap((controller) =>
      (controller.stateMachines ?? []).flatMap((machine) => {
        const cycle = idleCycle(controller, machine);
        if (!cycle) return [];
        return cycle.steps.flatMap((step) =>
          setsIn(step, owner, 'trigger').flatMap(({ target, value }) => {
            const propagator = nodes.find(({ node }) => node === target);
            if (!(value > 0) || propagator?.node.class !== PROPAGATOR) return [];
            const shown = shownFor(cycle, owner, propagator.path, step.from);
            const schedule = { at: step.from, shown };
            const bursts = burstsOf(target, propagator.frame, schedule, { locatorSets, radius });
            return bursts.map((burst) => ({ ...burst, period: cycle.period }));
          })
        );
      })
    )
  );
}

export function firedEntry(bursts) {
  const emitters = [];
  for (const { emitter, frame, fired, from, length, peak, values, period } of bursts) {
    const made = gpuEmitter(emitter, frame);
    if (!made?.emitter || emitters.length >= MAX_FIRED_EMITTERS) continue;
    emitters.push({
      ...made.emitter,
      rate: round4(peak),
      slots: Math.max(1, Math.ceil(peak * made.lifeMax)),
      burst: [period, length, ...values].map(round4),
      start: round4(fired + from),
      maps: made.maps,
    });
  }
  return emitters.sort((a, b) => a.start - b.start);
}

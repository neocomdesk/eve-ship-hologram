import {
  AT_REST,
  compose,
  multiply,
  restActions,
  restEffect,
  scalarAt,
  sourceAt,
} from './hologramEffects.mjs';
import { gpuEmitter } from './hologramEmitters.mjs';
import { evaluate } from './hologramExpression.mjs';
import { childrenOf, targetOf } from './hologramParticles.mjs';
import { round4 } from './hologramSkins.mjs';

const PROPAGATOR = 'EveChildEffectPropagator';
const PARTICLES = 'EveChildParticleSystem';
const GPU_EMITTER = /^Tr2Gpu(Unique|Shared)Emitter$/;
const LOCAL_LOCATORS = 0;
const LOCATOR_SET = 1;
const SPHERE_CURVE = 0;
const ALL_AT_ONCE = 2;
const CYCLE = 1;
const STATE_TIME = /StateTime\(\)\s*>\s*([\d.]+)/;
const MAX_STATES = 16;
const TICK = 0.005;
const SAMPLES = 8;
export const MAX_FIRED_EMITTERS = 256;
export const ONCE = 3600;
const PLAY = 'Tr2ActionPlayCurveSet';
const CURVE_SET_TIME = 'CurveSetTime';

export const EVENTS = {
  siege: { before: {}, after: { InSiegeMode: 1 } },
  siegeExit: { before: { InSiegeMode: 1 }, after: {} },
  warpExit: { before: { IsWarping: 1 }, after: {} },
};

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

const rangeIn = (set, name) => (set.ranges ?? []).find((range) => range.name === name);
const lengthOf = (curve) => curve?.keys?.at(-1)?.time ?? 0;
const wholeOf = (set) => ({
  startTime: 0,
  endTime: Math.max(0, ...(set.curves ?? []).map(lengthOf)),
});

function curveSetTime(sets, name) {
  const [first, second] = String(name).split('/');
  const spans = sets.flatMap((set) => {
    const range = second ? set.name === first && rangeIn(set, second) : rangeIn(set, first);
    if (range) return [(range.endTime ?? 0) - (range.startTime ?? 0)];
    return !second && set.name === first ? [wholeOf(set).endTime] : [];
  });
  return Math.max(0, ...spans);
}

function nextState(machine, state, variables, sets) {
  const taken = (state.transitions ?? []).flatMap((transition) => {
    const condition = transition.condition ?? '';
    const named = [...condition.matchAll(/CurveSetTime\("([^"]*)"\)/g)].map(([, name]) => name);
    const waits = [
      0,
      Number(condition.match(STATE_TIME)?.[1] ?? 0),
      ...named.map((name) => curveSetTime(sets, name)),
    ].sort((a, b) => a - b);
    const wait = waits.find((seconds) => {
      const functions = {
        ...AT_REST,
        IsAnimationPlaying: () => 0,
        StateTime: () => seconds + TICK,
        [CURVE_SET_TIME]: (name) => curveSetTime(sets, name),
      };
      try {
        return evaluate(condition, { variables, functions }) !== 0;
      } catch {
        return false;
      }
    });
    const to = machine.states.find((other) => other.name === transition.name);
    return wait === undefined || !to ? [] : [{ to, wait }];
  });
  return taken.sort((a, b) => a.wait - b.wait)[0] ?? null;
}

function walkFrom(machine, state, variables, sets) {
  const steps = [];
  let at = 0;
  while (state && steps.length < MAX_STATES && !steps.some((step) => step.state === state)) {
    const next = nextState(machine, state, variables, sets);
    steps.push({ state, from: at, to: at + (next?.wait ?? 0) });
    at += next?.wait ?? 0;
    state = next?.to;
  }
  return steps;
}

export function eventSteps(controller, machine, event, sets) {
  const stored = Object.fromEntries(
    (controller.variables ?? []).map(({ name, defaultValue }) => [name, defaultValue ?? 0])
  );
  const { before, after: then } = EVENTS[event];
  const moved = Object.keys({ ...before, ...then });
  const answers = (machine.states ?? []).some((state) =>
    (state.transitions ?? []).some((transition) =>
      moved.some((name) => transition.condition?.includes(name))
    )
  );
  if (!answers) return [];
  const start = machine.startState ?? machine.states?.[0];
  const rested = walkFrom(machine, start, { ...stored, ...before }, sets).at(-1)?.state;
  if (!rested) return [];
  return walkFrom(machine, rested, { ...stored, ...then }, sets).slice(1);
}

export function reachedAt(curve, distance, radius) {
  const length = curve?.keys?.at(-1)?.time ?? 0;
  for (let time = 0; time <= length; time += TICK)
    if (distance < scalarAt(curve, time) * radius) return time;
  return null;
}

const rateOf = (binding) => (time) =>
  [sourceAt(binding, time)].flat()[0] * (binding.scale ?? 1) + (binding.offset?.[0] ?? 0);

function rateWindow(binding, until) {
  const end = Math.min(until, binding.sourceObject.keys?.at(-1)?.time ?? 0);
  return windowOf(rateOf(binding), end);
}

function burstWindow(binding, from, to) {
  const rate = rateOf(binding);
  if (rate(from) > 0 || rate(to) > 0) return null;
  return windowOf((age) => rate(from + age), to - from);
}

function windowOf(rate, end) {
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
  const method = node.triggerMethood ?? SPHERE_CURVE;
  if (method !== SPHERE_CURVE && method !== ALL_AT_ONCE) return [];
  const source = node.effect?.source;
  if (!source) return [];
  const [low, high] = [node.randScaleMin ?? 1, node.randScaleMax ?? 1];
  const scaling = (node.effectScaling ?? [1, 1, 1]).map((side) => (side * (low + high)) / 2);
  const curve = node.triggerSphereRadiusCurve;
  const length = curve?.keys?.at(-1)?.time ?? 0;
  const waits = node.replayAfterDelay ? (node.stopToClearDelay ?? 0) : 0;
  const cleared = node.skipCleanup || method === ALL_AT_ONCE ? Infinity : length + waits;
  const { locators, reach } = placesOf(node, hull);
  const bindings = bindingsOf(source);
  return locators.flatMap((locator) => {
    const fired =
      method === ALL_AT_ONCE ? 0 : reachedAt(curve, Math.hypot(...locator.position), reach);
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

const isShown = ({ path }) =>
  path.every(({ display }) => display !== false && display !== 0);

function placedNodes(root, placement) {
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
  return nodes;
}

function pulsesOf(binding, length) {
  const rate = rateOf(binding);
  const ends = [];
  for (let time = TICK; time <= length + TICK / 2; time += TICK)
    if (rate(Math.min(time, length) - TICK) !== 0 && (time > length - TICK || rate(time) === 0))
      ends.push(Math.min(time, length));
  return ends;
}

function standingPulses(nodes) {
  const plays = nodes
    .flatMap(({ node }) => node.controllers ?? [])
    .flatMap((controller) => restActions(controller))
    .flatMap(({ action }) => (action.class === PLAY && !action.rangeName ? action.curveSetName : []));
  return nodes
    .flatMap(({ node }) => node.curveSets ?? [])
    .filter((set) => set && (set.playOnLoad !== false || plays.includes(set.name)))
    .flatMap((set) => set.bindings ?? [])
    .flatMap((binding) => {
      const { sourceObject: curve, destinationObject, destinationAttribute } = binding ?? {};
      if (destinationAttribute !== 'trigger' || curve?.extrapolationAfter !== CYCLE) return [];
      const period = lengthOf(curve);
      const ends = pulsesOf(binding, period);
      return ends.map((at, i) => ({
        target: destinationObject,
        at,
        shown: (ends[i + 1] ?? ends[0] + period) - at,
        period,
      }));
    });
}

export function standingEmitters(root, { locatorSets, radius, placement = null }) {
  const nodes = placedNodes(root, placement);
  return standingPulses(nodes).flatMap(({ target, period, ...schedule }) => {
    const propagator = nodes.find(({ node }) => node === target);
    if (propagator?.node.class !== PROPAGATOR || target.skipCleanup) return [];
    if (!isShown(propagator)) return [];
    const bursts = burstsOf(target, propagator.frame, schedule, { locatorSets, radius });
    return bursts.map((burst) => ({ ...burst, period }));
  });
}

export function firedEmitters(root, { locatorSets, radius, placement = null }) {
  const nodes = placedNodes(root, placement);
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

function pulseEnd(binding, from, to) {
  const keys = (binding.sourceObject.keys ?? []).map(({ time }) => time ?? 0);
  const times = keys.flatMap((time, i) => [time, (time + (keys[i + 1] ?? time)) / 2]);
  for (let time = from; time <= to; time += TICK) times.push(time);
  const set = times.filter(
    (time) =>
      time >= from &&
      time <= to &&
      [sourceAt(binding, time)].flat()[0] * (binding.scale ?? 1) + (binding.offset?.[0] ?? 0) !== 0
  );
  return set.length === 0 ? null : Math.max(...set) - from;
}

function triggersIn(step, owner, sets) {
  const set = setsIn(step, owner, 'trigger')
    .filter(({ value }) => value > 0)
    .map(({ target }) => ({ target, at: step.from, period: ONCE }));
  const played = (step.state.actions ?? [])
    .filter((action) => action.class === PLAY)
    .flatMap((play) =>
      sets
        .filter((curveSet) => curveSet.name === play.curveSetName)
        .flatMap((curveSet) => {
          const range = play.rangeName ? rangeIn(curveSet, play.rangeName) : wholeOf(curveSet);
          if (!range) return [];
          const [from, to] = [range.startTime ?? 0, range.endTime ?? 0];
          return (curveSet.bindings ?? [])
            .filter((binding) => binding?.destinationAttribute === 'trigger' && binding.sourceObject)
            .flatMap((binding) => {
              const end = pulseEnd(binding, from, to);
              if (end === null) return [];
              const period = range.looped && to > from ? to - from : ONCE;
              return [{ target: binding.destinationObject, at: step.from + end, period }];
            });
        })
    );
  return [...set, ...played];
}

function playedBursts(step, sets, nodes) {
  const plays = (step.state.actions ?? []).filter((action) => action.class === PLAY);
  return plays.flatMap((play) =>
    sets
      .filter((set) => set.name === play.curveSetName)
      .flatMap((set) => {
        const range = play.rangeName ? rangeIn(set, play.rangeName) : wholeOf(set);
        if (!range || range.looped) return [];
        const [from, to] = [range.startTime ?? 0, range.endTime ?? 0];
        return (set.bindings ?? []).flatMap((binding) => {
          if (binding?.destinationAttribute !== 'rate' || !binding.sourceObject) return [];
          const emitter = binding.destinationObject;
          const system = nodes.find(({ node }) => node.particleEmitters?.includes(emitter));
          if (!system || !GPU_EMITTER.test(emitter.class)) return [];
          const window = burstWindow(binding, from, to);
          return window
            ? [{ emitter, frame: system.frame, fired: step.from, period: ONCE, ...window }]
            : [];
        });
      })
  );
}

export function eventEmitters(root, { event, controllers, locatorSets, radius, placement = null }) {
  const nodes = placedNodes(root, placement);
  const sets = nodes.flatMap(({ node }) => node.curveSets ?? []).filter(Boolean);
  const run = [
    ...controllers.map((controller) => ({ controller, owner: root })),
    ...nodes.flatMap(({ node }) =>
      (node.controllers ?? []).map((controller) => ({ controller, owner: node }))
    ),
  ];
  const stepped = run.flatMap(({ controller, owner }) =>
    (controller?.stateMachines ?? []).flatMap((machine) =>
      eventSteps(controller, machine, event, sets).map((step) => ({ step, owner }))
    )
  );
  const triggers = stepped.flatMap(({ step, owner }) => triggersIn(step, owner, sets));
  const played = new Map();
  for (const { step } of stepped.toSorted((a, b) => a.step.from - b.step.from))
    for (const burst of playedBursts(step, sets, nodes))
      if (!played.has(burst.emitter)) played.set(burst.emitter, burst);
  const first = new Map();
  for (const trigger of triggers.toSorted((a, b) => a.at - b.at))
    if (!first.has(trigger.target)) first.set(trigger.target, trigger);
  const propagated = [...first.values()].flatMap(({ target, at, period }) => {
    const propagator = nodes.find(({ node }) => node === target);
    if (propagator?.node.class !== PROPAGATOR) return [];
    const schedule = { at, shown: Infinity };
    const bursts = burstsOf(target, propagator.frame, schedule, { locatorSets, radius });
    return bursts.map((burst) => ({ ...burst, period }));
  });
  return [...propagated, ...played.values()];
}

function shownIn(root, options, { played, held }) {
  const nodes = placedNodes(root, options.placement);
  try {
    restEffect(root, played, {}, held);
  } catch {
    return null;
  }
  return {
    nodes,
    shown: nodes.map(isShown),
  };
}

export function revealedEmitters(open, { rest, state, locatorSets, radius, placement = null }) {
  const options = { placement };
  const before = shownIn(open(), options, rest);
  const root = open();
  const after = shownIn(root, options, state);
  if (!before || !after) return [];
  const sets = after.nodes.flatMap(({ node }) => node.curveSets ?? []);
  return after.nodes.flatMap(({ node, frame }, i) => {
    if (node.class !== PROPAGATOR || !node.replayAfterDelay) return [];
    if (!after.shown[i] || before.shown[i]) return [];
    const loaded = sets
      .filter((set) => set && set.playOnLoad !== false)
      .flatMap((set) => {
        const { startTime, endTime } = wholeOf(set);
        return (set.bindings ?? [])
          .filter(
            (binding) =>
              binding?.destinationObject === node &&
              binding.destinationAttribute === 'trigger' &&
              binding.sourceObject
          )
          .flatMap((binding) => pulseEnd(binding, startTime, endTime) ?? []);
      });
    if (loaded.length === 0) return [];
    const period =
      lengthOf(node.triggerSphereRadiusCurve) + (node.stopToClearDelay ?? 0) + Math.min(...loaded);
    const schedule = { at: Math.min(...loaded), shown: Infinity };
    return burstsOf(node, frame, schedule, { locatorSets, radius }).map((burst) => ({
      ...burst,
      period,
    }));
  });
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

import { signalAt } from '../../src/signals.ts';
import { readExpression } from './hologramExpression.mjs';

const INHERITS = 'EveChildInheritProperties';
const CAMERA = 'EveCameraFxAttributes';
const VARIABLE = 'Tr2ControllerFloatVariable';
const SHIP_FX = 'EveSpaceObjectFxAttributes';
const DRIVER = /^(Tr2Curve|TriCurve|TriPerlin|TriValueBinding|Tr2Controller)/;
const DEFAULTS = {
  scaling: [1, 1, 1],
  translation: [0, 0, 0],
  rotation: [0, 0, 0, 1],
  color: [1, 1, 1, 1],
};
const LUMA = [0.2126, 0.7152, 0.0722];
const GOLDEN = 0.618034;
const APART = 37.31;
const CYCLE = 1;
const MIRROR = 2;
const BEND_STEPS = 16;
const SLACK = 0.01;
const PARTS = ['xyzw', 'rgba'];

const isNumber = (part) => typeof part === 'number';
const timed = (value) => Number(value.toPrecision(5));
const short = (value) => Number(value.toPrecision(4));

export function made(name, ...parts) {
  if (parts.every(isNumber)) return signalAt([name, ...parts])(0);
  const [a, b] = parts;
  if (name === '*' && (a === 0 || b === 0)) return 0;
  if (name === '*' && (a === 1 || b === 1)) return a === 1 ? b : a;
  if (name === '+' && (a === 0 || b === 0)) return a === 0 ? b : a;
  if ((name === '-' && b === 0) || (name === '/' && b === 1)) return a;
  if (name === '?' && isNumber(a)) return a === 0 ? parts[2] : b;
  return [name, ...parts];
}

export const written = (signal) => {
  if (isNumber(signal)) return timed(signal);
  if (!Array.isArray(signal)) return signal;
  const [name, ...parts] = signal;
  if (name === 'loop' || name === 'hold') return [name, parts[0], written(parts[1])];
  return [name, ...parts.map(written)];
};

const algebra = {
  apply: made,
  choose: (test, then, otherwise) => made('?', test, then, otherwise),
};
const sum = (...parts) => parts.reduce((total, part) => made('+', total, part), 0);
const times = (...parts) => parts.reduce((product, part) => made('*', product, part), 1);

export function grows(at) {
  if (at === 't') return true;
  if (!Array.isArray(at)) return false;
  const [name, a, b] = at;
  if (name === '+') return (grows(a) && isNumber(b)) || (grows(b) && isNumber(a));
  if (name === '-') return grows(a) && isNumber(b);
  if (name === '*') return (grows(a) && b > 0) || (grows(b) && a > 0);
  return name === '/' && grows(a) && b > 0;
}

function bend(from, to, along) {
  const length = to.time - from.time;
  const [a, b] = [(from.rightTangent ?? 0) * length, (to.leftTangent ?? 0) * length];
  const [square, cube] = [along * along, along * along * along];
  return (
    (2 * cube - 3 * square + 1) * from.value +
    (cube - 2 * square + along) * a +
    (3 * square - 2 * cube) * to.value +
    (cube - square) * b
  );
}

function straightened(points, slack) {
  const kept = [points[0]];
  let first = 0;
  for (let last = 2; last < points.length; last++) {
    const [from, to] = [points[first], points[last]];
    const fits = points.slice(first + 1, last).every(([time, value]) => {
      const along = (time - from[0]) / (to[0] - from[0]);
      return Math.abs(from[1] + (to[1] - from[1]) * along - value) <= slack;
    });
    if (fits) continue;
    first = last - 1;
    kept.push(points[first]);
  }
  return [...kept, points.at(-1)];
}

function pointsOf(keys) {
  const values = keys.map((key) => key.value ?? 0);
  const slack = SLACK * (Math.max(...values) - Math.min(...values));
  const points = [[keys[0].time ?? 0, values[0]]];
  for (let i = 1; i < keys.length; i++) {
    const [from, to] = [keys[i - 1], keys[i]].map((key) => ({
      ...key,
      time: key.time ?? 0,
      value: key.value ?? 0,
    }));
    if (!(to.time > from.time)) points.push([to.time, to.value]);
    else if ((from.interpolation ?? 0) === 0)
      points.push([to.time, from.value], [to.time, to.value]);
    else if (from.interpolation === 1) points.push([to.time, to.value]);
    else {
      const steps = Array.from({ length: BEND_STEPS + 1 }, (_, step) => [
        from.time + ((to.time - from.time) * step) / BEND_STEPS,
        bend(from, to, step / BEND_STEPS),
      ]);
      points.push(...straightened(steps, slack).slice(1));
    }
  }
  return points;
}

export function keyed(curve, at) {
  const keys = curve?.keys ?? [];
  if (keys.length === 0) return 0;
  const points = pointsOf(keys);
  const last = points.at(-1);
  if (points.every(([, value]) => value === last[1]) || !(last[0] > points[0][0])) return last[1];
  const mode = curve.extrapolationAfter;
  const turns = mode === CYCLE || mode === MIRROR;
  if (!turns && grows(at)) return last[1];
  const back = points.toReversed().map(([time, value]) => [2 * last[0] - time, value]);
  const whole = mode === MIRROR ? [...points, ...back.slice(1)] : points;
  return made(turns ? 'loop' : 'hold', whole.flatMap(([time, value]) => [timed(time), short(value)]), at);
}

function looped(name, keys, at) {
  return isNumber(at) ? signalAt([name, keys, at])(0) : [name, keys, at];
}

const partOf = (part) =>
  part?.length === 1 ? Math.max(...PARTS.map((names) => names.indexOf(part))) : -1;

const arity = (source) => {
  if (source.class === 'Tr2CurveVector3' || source.class === 'Tr2CurveVector3Expression') return 3;
  return ['Tr2CurveScalar', 'Tr2CurveScalarExpression', 'TriPerlinCurve', VARIABLE, SHIP_FX].includes(
    source.class
  )
    ? 1
    : 4;
};

function turned(angles, axis) {
  const [y, p, r] = angles.map((angle) => made('/', angle, 2));
  const wave = (name, angle) => made(name, angle);
  const [sy, cy] = [wave('sin', y), wave('cos', y)];
  const [sp, cp] = [wave('sin', p), wave('cos', p)];
  const [sr, cr] = [wave('sin', r), wave('cos', r)];
  const less = (a, b) => made('-', a, b);
  return [
    () => sum(times(cy, sp, cr), times(sy, cp, sr)),
    () => less(times(sy, cp, cr), times(cy, sp, sr)),
    () => less(times(cy, cp, sr), times(sy, sp, cr)),
    () => sum(times(cy, cp, cr), times(sy, sp, sr)),
  ][axis]();
}

export function liveSignals({ sets, colors = {}, attributeOf, wanted = () => true }) {
  const orders = new Map();
  const number = (curve) => {
    if (!curve || typeof curve !== 'object' || orders.has(curve)) return;
    orders.set(curve, orders.size);
    for (const input of curve.inputs ?? []) number(input);
  };
  for (const { set } of sets) {
    (set.curves ?? []).forEach(number);
    for (const { sourceObject } of set.bindings ?? []) number(sourceObject);
  }
  const orderOf = (curve) => orders.get(curve) ?? 0;
  const apart = (curve) => (orderOf(curve) * APART) % 256;
  const bound = new Map();
  for (const { set, at } of sets)
    for (const binding of set.bindings ?? []) {
      const { sourceObject: source, destinationObject: target } = binding;
      if (!source || !target || source.class === CAMERA) continue;
      if (!bound.has(target)) bound.set(target, []);
      bound.get(target).push({ binding, at });
    }
  const known = new Map();
  const open = new Set();

  const stored = (target, name, axis) => {
    const value = target[name] ?? DEFAULTS[name] ?? 0;
    return Array.isArray(value) ? (value[axis] ?? 0) : value;
  };

  function prop(target, name, axis = 0) {
    const writers = bound.get(target);
    if (!writers) return stored(target, name, axis);
    if (!known.has(target)) known.set(target, new Map());
    const cache = known.get(target);
    const key = `${name}.${axis}`;
    if (cache.has(key)) return cache.get(key);
    const token = `${orderOf(target)}${target.class}${key}`;
    if (open.has(token) && open.has(target)) return stored(target, name, axis);
    open.add(token);
    open.add(target);
    try {
      const value = driven(writers, target, name, axis);
      cache.set(key, value);
      return value;
    } finally {
      open.delete(token);
      open.delete(target);
    }
  }

  function driven(writers, target, name, axis) {
    for (const { binding, at } of writers.toReversed()) {
      const [member, part] = (binding.destinationAttribute ?? '').split('.');
      if (member !== name) continue;
      const { sourceObject: source, sourceAttribute = '' } = binding;
      const [, picked] = sourceAttribute.split('.');
      const whole = partOf(picked) < 0 && arity(source) > 1;
      if (partOf(part) >= 0 && !whole && partOf(part) !== axis) continue;
      if (whole && axis >= arity(source)) continue;
      const value = read(source, sourceAttribute, at, whole ? axis : Math.max(0, partOf(picked)));
      const shift = partOf(part) >= 0 && !whole ? 0 : axis;
      return sum(
        times(value, prop(binding, 'scale') || (binding.scale === undefined ? 1 : 0)),
        binding.offset ? prop(binding, 'offset', shift) : 0
      );
    }
    return stored(target, name, axis);
  }

  function read(source, attribute, at, axis) {
    if (source.class === INHERITS) {
      const color = colors[attribute];
      if (!color) throw new Error(`the colour ${attribute}, which no faction has`);
      return color[axis] ?? 1;
    }
    if (source.class === VARIABLE || source.class === SHIP_FX) {
      const held = attributeOf({ sourceObject: source, sourceAttribute: attribute });
      return source.class === VARIABLE && bound.has(source) ? prop(source, 'value') : held;
    }
    return curveAt(source, at, axis);
  }

  function curveAt(curve, at, axis = 0) {
    switch (curve.class) {
      case 'Tr2CurveScalar':
        return channel(curve, at, prop(curve, 'timeOffset'));
      case 'Tr2CurveVector3':
        return channel([curve.x, curve.y, curve.z][axis], at);
      case 'Tr2CurveColor': {
        const one = channel(
          [curve.r, curve.g, curve.b, curve.a][axis],
          at,
          prop(curve, 'timeOffset')
        );
        return curve.srgbOutput && axis < 3 ? made('pow', one, 1 / 2.2) : one;
      }
      case 'Tr2CurveEulerRotation':
        return turned(
          [curve.yaw, curve.pitch, curve.roll].map((angle) => channel(angle, at)),
          axis
        );
      case 'Tr2CurveColorMixer':
        return blended(curve, axis);
      case 'TriPerlinCurve': {
        const moment = times(sum(at, apart(curve)), prop(curve, 'speed') || (curve.speed ?? 1));
        const noise = ['noise', moment, curve.alpha ?? 1.1, curve.beta ?? 2, curve.N ?? 3];
        return sum(times(made(...noise), curve.scale ?? 1), curve.offset ?? 0);
      }
      case 'Tr2CurveScalarExpression':
        return expressed(curve.expression, curve, at);
      case 'Tr2CurveVector3Expression':
        return expressed(
          [curve.expressionX, curve.expressionY, curve.expressionZ][axis],
          curve,
          at
        );
      case 'Tr2CurveEulerRotationExpression':
        return turned(
          [curve.expressionYaw, curve.expressionPitch, curve.expressionRoll].map((one) =>
            expressed(one, curve, at)
          ),
          axis
        );
      default:
        throw new Error(`a curve of the kind ${curve.class} is not read`);
    }
  }

  function channel(curve, at, offset = 0) {
    if (!curve) return 0;
    const shift = offset === 0 ? (curve.timeOffset ?? 0) : offset;
    const moment = made('-', made('/', at, curve.timeScale ?? 1), shift);
    const found = keyedLazily(curve, moment);
    return found;
  }

  function keyedLazily(curve, at) {
    const value = keyed(curve, 't');
    if (isNumber(value) && (grows(at) || (curve.keys ?? []).length < 2)) return value;
    const spread = keyed({ ...curve }, ['wrap', 't', 1]);
    return isNumber(spread) ? spread : looped(spread[0], spread[1], at);
  }

  function blended(curve, axis) {
    const color = (i) => {
      const from = curve.color1 ? prop(curve, 'color1', i) : 1;
      if (!curve.color2) return from;
      const change = made('-', prop(curve, 'color2', i), from);
      return sum(from, times(change, prop(curve, 'lerpValue')));
    };
    if (axis === 3) return color(3);
    const level = (name) => (curve[name] === undefined && !bound.has(curve) ? 1 : prop(curve, name));
    const grey = sum(...LUMA.map((weight, i) => times(weight, color(i))));
    const strength = curve.saturation === undefined ? 1 : level('saturation');
    const vivid = sum(grey, times(made('-', color(axis), grey), strength));
    return times(vivid, curve.brightness === undefined ? 1 : level('brightness'));
  }

  function expressed(expression, curve, at) {
    if (!expression) return 0;
    const inputAt = (index, moment) => {
      if (!isNumber(index)) throw new Error('an expression that picks its curve as it goes');
      const source = curve.inputs?.[Math.trunc(index + 0.5)];
      return source ? curveAt(source, moment) : 0;
    };
    const drawn = (from, to) => from + (to - from) * ((orderOf(curve) * GOLDEN) % 1);
    const noise = (x, damping, frequency, octaves) =>
      made('noise', sum(x, apart(curve)), damping, frequency, Math.trunc(octaves + 0.5));
    const variables = { time: at, pi: Math.PI, pi2: 2 * Math.PI };
    for (const name of ['input1', 'input2', 'input3', 'input4'])
      variables[name] = prop(curve, name);
    return readExpression(expression, {
      variables,
      algebra,
      functions: {
        fractal: noise,
        noise: (x) => noise(x, 1, 1, 1),
        randomConstant: drawn,
        randconst: drawn,
        randhash: drawn,
        input: (index) => inputAt(index, at),
        inputAt,
        clamp: (value, least, most) => made('min', made('max', value, least), most),
        min: (a, b) => made('min', a, b),
        max: (a, b) => made('max', a, b),
        sin: (a) => made('sin', a),
        cos: (a) => made('cos', a),
      },
    });
  }

  const live = [];
  const still = new Set();
  for (const [target, writers] of bound) {
    if (DRIVER.test(target.class ?? '') || !wanted(target)) continue;
    const members = new Set(
      writers.map(({ binding }) => (binding.destinationAttribute ?? '').split('.')[0])
    );
    for (const name of members) {
      const value = target[name];
      const axes = Array.isArray(value) ? value.length : 1;
      for (let axis = 0; axis < axes; axis++)
        try {
          const signal = prop(target, name, axis);
          if (isNumber(signal)) continue;
          const at = signalAt(signal);
          if (!at) throw new Error('a signal it could not write');
          live.push({ target, name, axis: Array.isArray(value) ? axis : null, signal, at });
        } catch (error) {
          still.add(error.message);
        }
    }
  }
  return { live, still: [...still] };
}

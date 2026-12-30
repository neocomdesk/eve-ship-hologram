import { describe, expect, it } from 'vitest';
import { signalAt } from '../../src/signals.ts';
import { grows, keyed, liveSignals, made, written } from './hologramSignals.mjs';

const key = (time, value, interpolation = 1, tangents = {}) => ({
  time,
  value,
  interpolation,
  leftTangent: 0,
  rightTangent: 0,
  ...tangents,
});

describe('made', () => {
  it('works out what does not change and leaves the rest', () => {
    expect(made('+', 2, 3)).toBe(5);
    expect(made('*', 1, 't')).toBe('t');
    expect(made('*', 0, 't')).toBe(0);
    expect(made('?', 1, 't', 4)).toBe('t');
    expect(made('+', 't', 3)).toEqual(['+', 't', 3]);
  });

  it('knows which times only grow', () => {
    expect(grows(['-', ['*', 't', 2], 4])).toBe(true);
    expect(grows(['wrap', 't', 4])).toBe(false);
  });
});

describe('keyed', () => {
  it('is settled at the last key of a curve that plays once', () => {
    expect(keyed({ keys: [key(0, 1), key(2, 5)] }, 't')).toBe(5);
  });

  it('loops a curve that cycles, and turns back one that mirrors', () => {
    const keys = [key(0, 1), key(2, 5)];
    expect(keyed({ keys, extrapolationAfter: 1 }, 't')).toEqual(['loop', [0, 1, 2, 5], 't']);
    expect(keyed({ keys, extrapolationAfter: 2 }, 't')).toEqual(['loop', [0, 1, 2, 5, 4, 1], 't']);
  });

  it('follows held and eased keys', () => {
    const held = keyed({ keys: [key(0, 1, 0), key(2, 5)], extrapolationAfter: 1 }, 't');
    expect(signalAt(held)(1.9)).toBe(1);
    const eased = keyed({ keys: [key(0, 0, 2), key(2, 1, 2)], extrapolationAfter: 1 }, 't');
    expect(signalAt(eased)(0.5)).toBeCloseTo(0.156, 1);
    expect(signalAt(eased)(1)).toBeCloseTo(0.5, 1);
  });
});

describe('liveSignals', () => {
  const quad = { class: 'EveChildQuad', brightness: 0, color: [1, 1, 1, 1], scaling: [1, 1, 1] };
  const bind = (sourceObject, destinationAttribute, over = {}) => ({
    sourceObject,
    destinationObject: quad,
    destinationAttribute,
    ...over,
  });
  const found = (bindings, at = 't') =>
    liveSignals({ sets: [{ set: { bindings }, at }], attributeOf: () => 7 });
  const one = (bindings, time) => {
    const { live, still } = found(bindings);
    expect(still).toEqual([]);
    return live.map(({ name, axis, at }) => [name, axis, at(time)]);
  };
  const ramp = { class: 'Tr2CurveScalar', keys: [key(0, 0), key(4, 1)], extrapolationAfter: 1 };

  it('gives each part a curve drives, scaled and moved by its binding', () => {
    expect(one([bind(ramp, 'brightness', { scale: 2, offset: [1, 0, 0, 0] })], 6)).toEqual([
      ['brightness', null, 2],
    ]);
    expect(one([bind(ramp, 'color.g')], 5)).toEqual([['color', 1, 0.25]]);
  });

  it('works through an expression and what its numbers are bound to', () => {
    const curve = {
      class: 'Tr2CurveScalarExpression',
      expression: 'input(0)*input1+max(time, 2)',
      inputs: [ramp],
      input1: 0,
    };
    const drives = { ...bind(ramp, 'input1'), destinationObject: curve };
    expect(one([drives, bind(curve, 'brightness')], 6)).toEqual([['brightness', null, 6.25]]);
  });

  it('gives noise a start of its own for each curve, and the same each time', () => {
    const noise = () => ({ class: 'TriPerlinCurve', speed: 2, scale: 3, offset: -1 });
    const [a, b] = found([bind(noise(), 'brightness'), bind(noise(), 'scaling.x')]).live;
    expect(a.at(5)).not.toBe(b.at(5));
    expect(a.at(5)).toBeGreaterThanOrEqual(-1);
    expect(a.at(5)).toBeLessThanOrEqual(2);
  });

  it('leaves out what stands still and says what it cannot read', () => {
    const steady = { class: 'Tr2CurveScalar', keys: [key(0, 3)] };
    expect(found([bind(steady, 'brightness')])).toEqual({ live: [], still: [] });
    const odd = { class: 'Tr2CurveScalarExpression', expression: 'rint(time)' };
    expect(found([bind(odd, 'brightness')]).still).toHaveLength(1);
    expect(found([bind({ class: 'Odd' }, 'brightness')]).still).toHaveLength(1);
  });
});

describe('written', () => {
  it('shortens the numbers of a signal but not the times of its keys', () => {
    const signal = ['+', ['*', 't', 0.123456789], ['loop', [0, 1, 3.4567, 2], 't']];
    expect(written(signal)).toEqual(['+', ['*', 't', 0.12346], ['loop', [0, 1, 3.4567, 2], 't']]);
  });
});

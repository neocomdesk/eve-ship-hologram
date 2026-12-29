import { round4 } from './hologramSkins.mjs';

const STEP = 0.125;
const MAX_STEPS = 240;
const STEADY = 1e-3;
const CLOSE = 0.004;
const BRIGHTNESS = 'FresnelFactors';
const SRT = 'EveChildModifierSRT';
const LIT = 5;

const boundMember = ({ destinationAttribute }) => (destinationAttribute ?? '').split('.')[0];

const brightnessOf = (area) =>
  area.effect?.parameters?.find(({ name }) => name === BRIGHTNESS)?.value?.slice(0, 3);

const sizesVary = ([first, ...others]) =>
  others.some((size) => size.some((side, axis) => Math.abs(side - first[axis]) > STEADY));

function faultOf(node, rest) {
  if (node.useSRT === false || (node.transformModifiers ?? []).some((one) => one.class === SRT))
    return 'a pulsing mesh sized by more than its own scaling';
  if (rest.some((side) => side === 0)) return 'a pulsing mesh of no size at rest';
  return null;
}

export function markPulses(set, { from, to }, settleAt) {
  const meshes = new Set(
    (set.bindings ?? [])
      .filter((binding) => binding.sourceObject && boundMember(binding) === 'scaling')
      .map((binding) => binding.destinationObject)
      .filter((node) => node?.class === 'EveChildMesh')
  );
  if (meshes.size === 0 || !(to > from)) return;
  const steps = Math.min(MAX_STEPS, Math.ceil((to - from) / STEP));
  const times = Array.from({ length: steps + 1 }, (_, i) => ((to - from) * i) / steps);
  const taken = new Map([...meshes].map((node) => [node, { sizes: [], brightness: [] }]));
  for (const time of times) {
    settleAt(from + time);
    for (const [node, { sizes, brightness }] of taken) {
      sizes.push([...node.scaling]);
      brightness.push(new Map((node.mesh?.additiveAreas ?? []).map((a) => [a, brightnessOf(a)])));
    }
  }
  settleAt(from);
  for (const [node, { sizes, brightness }] of taken) {
    if (!sizesVary(sizes)) continue;
    const fault = faultOf(node, sizes[0]);
    node.pulse = fault ? { fault } : { length: to - from, times, sizes, brightness };
  }
}

function straight(rows, first, last, slack) {
  const [from, to] = [rows[first], rows[last]];
  return rows.slice(first + 1, last).every((row) => {
    const along = (row[0] - from[0]) / (to[0] - from[0]);
    return row.every((value, i) => Math.abs(from[i] + (to[i] - from[i]) * along - value) <= slack);
  });
}

function thinned(rows, slack = CLOSE) {
  const kept = [rows[0]];
  let first = 0;
  for (let last = 2; last < rows.length; last++) {
    if (straight(rows, first, last, slack)) continue;
    first = last - 1;
    kept.push(rows[first]);
  }
  return [...kept, rows.at(-1)];
}

export function layerPulse({ length, times, sizes, brightness }, area, fresnel) {
  const rows = times.map((time, i) => [
    time,
    ...sizes[i].map((side, axis) => side / sizes[0][axis]),
    ...(brightness[i].get(area) ?? fresnel),
  ]);
  return { length: round4(length), rows: thinned(rows).map((row) => row.map(round4)) };
}

export const everLit = ({ rows }) => rows.some((row) => row[LIT] !== 0);

const CLOCKED = { CurrentTime: 'value', FresnelFactors: 'value.y' };
const CYCLE = 1;
const SAMPLES_A_SECOND = 30;
const MAX_SAMPLES = 720;
const SLACK = 0.002;

function loopedSpan(curve, range) {
  if (range.looped) return [range.from, range.to];
  if (curve.extrapolationAfter !== CYCLE) return null;
  const last = curve.keys?.at(-1)?.time ?? 0;
  return [0, (last + (curve.timeOffset ?? 0)) * (curve.timeScale ?? 1)];
}

export function markClocks(set, range, bindings, sourceAt) {
  const speed = set.scale > 0 ? set.scale : 1;
  for (const binding of bindings) {
    const { sourceObject: curve, destinationObject: target } = binding;
    if (curve?.class !== 'Tr2CurveScalar' || !target) continue;
    if (CLOCKED[target.name] !== binding.destinationAttribute) continue;
    const span = loopedSpan(curve, range);
    if (!span || !(span[1] > span[0])) continue;
    const [from, to] = span;
    const steps = Math.min(MAX_SAMPLES, Math.ceil((to - from) * SAMPLES_A_SECOND));
    const rows = Array.from({ length: steps + 1 }, (_, i) => {
      const at = ((to - from) * i) / steps;
      const time = from + Math.min(at, (to - from) * (1 - 1e-6));
      const value = sourceAt(binding, time) * (binding.scale ?? 1) + (binding.offset?.[0] ?? 0);
      return [at / speed, value];
    });
    if (rows.every(([, value]) => Math.abs(value - rows[0][1]) <= STEADY)) continue;
    target.loop = {
      length: round4((to - from) / speed),
      rows: thinned(rows, SLACK).map((row) => row.map(round4)),
    };
  }
}

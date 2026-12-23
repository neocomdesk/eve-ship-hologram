import { curveValue, write } from './hologramEffects.mjs';

const SAMPLES = 32;
const STEPS = 4;
const STEADY = 1e-3;
const BRIGHTNESS = 'FresnelFactors';
const NO_OFFSET = [0, 0, 0, 0];

const memberOf = (binding) => (binding.destinationAttribute ?? '').split('.')[0];

function valueAt(target, member, bindings, time) {
  const now = { ...target, [member]: [...target[member]] };
  for (const { sourceObject, destinationAttribute, scale, offset } of bindings)
    write(
      now,
      destinationAttribute,
      curveValue(sourceObject, time),
      scale ?? 1,
      offset ?? NO_OFFSET
    );
  return now[member];
}

function sampled(from, to, read) {
  const first = read(from);
  return Array.from({ length: SAMPLES }, (_, i) =>
    read(from + ((to - from) * (i + 1)) / SAMPLES)
  ).some((value) => value.some((part, i) => Math.abs(part - first[i]) > STEADY));
}

function timesOf(bindings, from, to) {
  const keyed = bindings
    .flatMap(({ sourceObject }) => sourceObject.keys?.map((key) => key.time) ?? [])
    .filter((time) => time > from && time < to);
  const corners = [...new Set([from, ...keyed, to])].sort((a, b) => a - b);
  return corners.flatMap((corner, i) =>
    i === 0
      ? [corner]
      : Array.from(
          { length: STEPS },
          (_, step) => corners[i - 1] + ((corner - corners[i - 1]) * (step + 1)) / STEPS
        )
  );
}

export function markPulses(set, [from, to]) {
  const bindings = (set.bindings ?? []).filter(
    ({ sourceObject, destinationObject }) => sourceObject && destinationObject
  );
  const boundTo = (target, member) =>
    bindings.filter(
      (binding) => binding.destinationObject === target && memberOf(binding) === member
    );
  const meshes = new Set(
    bindings
      .filter(
        (binding) =>
          binding.destinationObject.class === 'EveChildMesh' && memberOf(binding) === 'scaling'
      )
      .map((binding) => binding.destinationObject)
  );
  for (const mesh of meshes) {
    const sizing = boundTo(mesh, 'scaling');
    const sizeAt = (time) => valueAt(mesh, 'scaling', sizing, time);
    if (!sampled(from, to, sizeAt)) continue;
    const settings = (mesh.mesh?.additiveAreas ?? [])
      .flatMap((area) => area.effect?.parameters ?? [])
      .filter((parameter) => parameter.name === BRIGHTNESS);
    const lighting = settings.map((setting) => boundTo(setting, 'value'));
    const times = timesOf([...sizing, ...lighting.flat()], from, to);
    const rest = sizeAt(from);
    if (rest.some((size) => size === 0)) continue;
    mesh.pulse = {
      length: to - from,
      times: times.map((time) => time - from),
      sizes: times.map((time) => sizeAt(time).map((size, axis) => size / rest[axis])),
    };
    settings.forEach((setting, i) => {
      if (lighting[i].length > 0)
        setting.pulse = times.map((time) => valueAt(setting, 'value', lighting[i], time));
    });
  }
}

export function layerPulse({ length, times, sizes }, fresnel, brightness) {
  return {
    length,
    rows: times.map((time, i) => [
      time,
      ...sizes[i],
      ...(brightness?.[i].slice(0, fresnel.length) ?? fresnel),
    ]),
  };
}

export const brightnessPulse = (effect) =>
  effect?.parameters?.find((parameter) => parameter.name === BRIGHTNESS)?.pulse;

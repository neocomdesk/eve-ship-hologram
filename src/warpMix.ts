import { boosterLevel, warpExit, type Flight } from './shipSpeed.ts';

export const warpMix = (
  warp: number,
  hasWarpSet: boolean,
  siege = 0,
  hasSiegeSet = false
) => ({
  rest: (1 - warp) * (hasSiegeSet ? 1 - siege : 1),
  inWarp: hasWarpSet ? warp : 0,
  inSiege: hasSiegeSet ? siege * (1 - warp) : 0,
});

export const WARP_LIGHT = [1, 99 / 255, 51 / 255] as const;

export const warpLightGlsl = `vec3(${WARP_LIGHT.map((value) => value.toFixed(4)).join(', ')})`;

export const WARP_RAMP_SECONDS = 2.5;

export const warpRampLength = (animate: boolean, clipLength: number | undefined) =>
  animate ? (clipLength || WARP_RAMP_SECONDS) : 0;

export const WARP_ENGINE_SECONDS = 1.5;

export const ramp = () => {
  let from = 0;
  let to = 0;
  let since = 0;
  let length = 0;
  const at = (seconds: number) =>
    length > 0 ? from + (to - from) * Math.min(1, Math.max(0, (seconds - since) / length)) : to;
  return {
    at,
    start(target: number, starts: number, takes: number, now: number, value = at(now)) {
      from = value;
      to = target;
      since = starts;
      length = takes;
    },
    moving: (seconds: number) => seconds - since < length,
  };
};

export interface WarpTiming {
  step?: number;
  into?: number[];
  outOf?: number[];
  rise?: number[];
  flight?: Flight | null;
}

const RISE_STEP = 0.25;

const sampled = (samples: number[], step: number, since: number) => {
  const along = Math.max(0, since / step);
  const at = Math.min(samples.length - 1, Math.floor(along));
  const next = Math.min(samples.length - 1, at + 1);
  return samples[at]! + (samples[next]! - samples[at]!) * Math.min(1, along - at);
};

export const warpSequence = () => {
  const ramped = ramp();
  const body = ramp();
  let timing: WarpTiming = {};
  let flight = { to: 0, since: 0, held: 0, animate: false };
  let leaving: (ReturnType<typeof warpExit> & { from: number }) | null = null;
  const engines = (seconds: number) =>
    leaving ? boosterLevel(leaving.speedRatio(seconds - leaving.from)) : ramped.at(seconds);
  const lamps = (seconds: number) => {
    if (!leaving) return ramped.at(seconds);
    const ratio = leaving.speedRatio(seconds - leaving.from);
    const { rise } = timing;
    return rise?.length ? sampled(rise, RISE_STEP, ratio) : Math.min(1, ratio / 2);
  };
  const colour = (seconds: number) => {
    const { to, since, held, animate } = flight;
    if (!animate) return to;
    const samples = to ? timing.into : timing.outOf;
    if (!samples?.length) return to ? engines(seconds) : held * engines(seconds);
    const done = sampled(samples, timing.step ?? 1, seconds - since);
    return to ? held + (1 - held) * done : held * done;
  };
  const coloured = (seconds: number) => {
    const samples = flight.to ? timing.into : timing.outOf;
    return (
      !flight.animate ||
      seconds - flight.since >= ((samples?.length ?? 1) - 1) * (timing.step ?? 1)
    );
  };
  return {
    engines,
    lamps,
    body: body.at,
    colour,
    tune(next: WarpTiming) {
      timing = next;
    },
    set(inWarp: boolean, animate: boolean, clipLength: number | undefined, seconds: number) {
      const target = inWarp ? 1 : 0;
      const level = engines(seconds);
      const flown =
        !inWarp && animate && timing.flight && body.at(seconds) === 1
          ? { ...warpExit(timing.flight), from: seconds }
          : null;
      const lead = flown ? flown.dropsOut : animate ? WARP_ENGINE_SECONDS : 0;
      const colourFrom = flown ? seconds + lead : seconds;
      flight = { to: target, since: colourFrom, held: colour(seconds), animate };
      leaving = flown;
      if (flown) ramped.start(target, seconds + lead, 0, seconds, level);
      else ramped.start(target, seconds, lead, seconds, level);
      body.start(target, seconds + lead, warpRampLength(animate, clipLength), seconds);
      return seconds + lead;
    },
    moving: (seconds: number) =>
      (leaving !== null && seconds - leaving.from < leaving.stops) ||
      ramped.moving(seconds) ||
      body.moving(seconds) ||
      !coloured(seconds),
  };
};

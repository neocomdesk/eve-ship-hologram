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
    start(target: number, starts: number, takes: number, now: number) {
      from = at(now);
      to = target;
      since = starts;
      length = takes;
    },
    moving: (seconds: number) => seconds - since < length,
  };
};

export const warpSequence = () => {
  const engines = ramp();
  const body = ramp();
  return {
    engines: engines.at,
    body: body.at,
    set(inWarp: boolean, animate: boolean, clipLength: number | undefined, seconds: number) {
      const target = inWarp ? 1 : 0;
      const lead = animate ? WARP_ENGINE_SECONDS : 0;
      engines.start(target, seconds, lead, seconds);
      body.start(target, seconds + lead, warpRampLength(animate, clipLength), seconds);
      return seconds + lead;
    },
    moving: (seconds: number) => engines.moving(seconds) || body.moving(seconds),
  };
};

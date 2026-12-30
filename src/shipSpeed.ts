export type Flight = readonly [warpSpeed: number, maxVelocity: number, inertia: number];

const AU = 149_597_870_700;
const TUNNEL_END_SHARE = 1e-5 * 3;
const DROP_OUT_SPEED = 100;
const SETTLED_AFTER = 5;
const DROPS_OUT_AFTER = 2;

export function readFlight(value: unknown): Flight | null {
  const given = Array.isArray(value) && value.length === 3 ? (value as unknown[]) : null;
  return given?.every((one) => typeof one === 'number' && Number.isFinite(one) && one > 0)
    ? (given as unknown as Flight)
    : null;
}

export function warpExit([warpSpeed, maxVelocity, inertia]: Flight) {
  const dropSpeed = Math.min(maxVelocity / 2, DROP_OUT_SPEED);
  const dropsOut = DROPS_OUT_AFTER;
  const braking = Math.log((TUNNEL_END_SHARE * AU * warpSpeed) / dropSpeed) / dropsOut;
  return {
    dropsOut,
    stops: dropsOut + SETTLED_AFTER * inertia,
    speedRatio(since: number) {
      const rate = since < dropsOut ? braking : 1 / inertia;
      return (dropSpeed * Math.exp((dropsOut - since) * rate)) / maxVelocity;
    },
  };
}

const BOOSTER_PER_SPEED = 0.8;

export const boosterLevel = (speedRatio: number) => Math.min(1, BOOSTER_PER_SPEED * speedRatio);

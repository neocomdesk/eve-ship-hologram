export const CARD_GLOW = [
  1, 0.957, 0.776, 0.581, 0.387, 0.28, 0.204, 0.151, 0.108, 0.065, 0.032, 0.004, 0,
] as const;

export const CARD_GLOW_STEPS_PER_REACH = 32;

export function cardGlow(reach: number) {
  const at = Math.min(Math.max(reach, 0) * CARD_GLOW_STEPS_PER_REACH, CARD_GLOW.length - 1);
  const index = Math.floor(at);
  const next = Math.min(index + 1, CARD_GLOW.length - 1);
  return CARD_GLOW[index] + (CARD_GLOW[next] - CARD_GLOW[index]) * (at - index);
}

const last = CARD_GLOW.length - 1;

export const cardGlowGlsl = `const float CARD_GLOW[${CARD_GLOW.length}] = float[${CARD_GLOW.length}](${CARD_GLOW.map((value) => value.toFixed(3)).join(', ')});

float cardGlow(float reach) {
  float at = min(reach * ${CARD_GLOW_STEPS_PER_REACH}.0, ${last}.0);
  int index = int(floor(at));
  return mix(CARD_GLOW[index], CARD_GLOW[min(index + 1, ${last})], at - float(index));
}`;

import { expect, it } from 'vitest';
import { TARGET_ORBIT, targetAt, targetRange } from './target.ts';

it('goes round the ship level with it, far out, once a turn', () => {
  const centre = [1, 2, 3];
  const start = targetAt(0, 500, centre);
  const half = targetAt(TARGET_ORBIT.seconds / 2, 500, centre);
  const whole = targetAt(TARGET_ORBIT.seconds, 500, centre);
  for (const place of [start, half]) {
    expect(place[1]).toBe(2);
    expect(Math.hypot(place[0] - 1, place[2] - 3)).toBeCloseTo(targetRange(500));
  }
  expect(half[0] - 1).toBeCloseTo(1 - start[0]);
  whole.forEach((value, i) => expect(value).toBeCloseTo(start[i]!));
  expect(targetRange(10)).toBe(TARGET_ORBIT.least);
});

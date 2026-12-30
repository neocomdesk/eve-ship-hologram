export const TARGET_ORBIT = { seconds: 120, radii: 24, least: 5000, bearing: 0.6 };

export const targetRange = (radius: number) =>
  Math.max(TARGET_ORBIT.radii * radius, TARGET_ORBIT.least);

export function targetAt(
  seconds: number,
  radius: number,
  centre: ArrayLike<number>
): [number, number, number] {
  const turn = TARGET_ORBIT.bearing + (seconds / TARGET_ORBIT.seconds) * 2 * Math.PI;
  const range = targetRange(radius);
  return [
    centre[0]! + Math.sin(turn) * range,
    centre[1]!,
    centre[2]! + Math.cos(turn) * range,
  ];
}

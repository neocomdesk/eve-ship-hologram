export function screenShape(width: number, height: number, padding: number): [number, number] {
  const short = Math.min(width, height) * (1 - Math.min(Math.max(padding, 0), 0.9));
  return [short / width, short / height];
}

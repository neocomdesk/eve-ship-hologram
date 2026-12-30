export const LINE_FLOATS = 15;

export interface LineDraw<Texture> {
  map: Texture;
  rows: number[][];
}

export const isLines = (value: unknown): value is LineDraw<string> => {
  const { map, rows } = (value ?? {}) as Partial<LineDraw<string>>;
  return (
    typeof map === 'string' &&
    Array.isArray(rows) &&
    rows.every(
      (row) =>
        Array.isArray(row) &&
        row.length === LINE_FLOATS &&
        row.every((item) => Number.isFinite(item))
    )
  );
};

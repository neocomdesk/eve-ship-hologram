export const LINE_FLOATS = 15;
export const isLines = (value) => {
    const { map, rows } = (value ?? {});
    return (typeof map === 'string' &&
        Array.isArray(rows) &&
        rows.every((row) => Array.isArray(row) &&
            row.length === LINE_FLOATS &&
            row.every((item) => Number.isFinite(item))));
};

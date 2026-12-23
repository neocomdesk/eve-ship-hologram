const TRIGLAVIAN_RED = [0.0235, 0.0039, 0.0039];
const TRIGLAVIAN_OLIVE_FRESNEL = [0.0352, 0.0547, 0.0313];
const TRIGLAVIAN_OLIVE = [0.12, 0.11, 0.062];
const near = (a, b) => a.every((value, i) => Math.abs(value - b[i]) < 0.0005);
const isTriglavianHull = ({ diffuse, fresnel }) => near(diffuse, TRIGLAVIAN_RED) && near(fresnel, TRIGLAVIAN_OLIVE_FRESNEL);
const fixedArea = (area) => ({
    ...area,
    materials: area.materials.map((material) => isTriglavianHull(material)
        ? { ...material, diffuse: TRIGLAVIAN_OLIVE }
        : material),
});
export function fixedColors(colors) {
    const { areas } = colors;
    return {
        ...fixedArea(colors),
        ...(areas
            ? {
                areas: Object.fromEntries(Object.entries(areas).map(([type, area]) => [
                    type,
                    fixedArea(area),
                ])),
            }
            : {}),
    };
}

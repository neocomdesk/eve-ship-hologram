export const PLAIN_LOOK = { cut: false, paint: 1, heat: null, tone: 0 };
const HEAT_VALUES = 12;
const isHeat = (value) => Array.isArray(value) && value.length === HEAT_VALUES && value.every(Number.isFinite);
export function readAreaLooks(entry) {
    const { runs, looks } = (entry ?? {});
    if (!Array.isArray(runs) || !Array.isArray(looks))
        return null;
    return {
        runs: runs,
        looks: [
            PLAIN_LOOK,
            ...looks.map((look) => {
                const { cut, paint, heat, tone } = (look ?? {});
                return {
                    cut: cut === true,
                    paint: typeof paint === 'number' ? paint : 1,
                    heat: isHeat(heat) ? heat : null,
                    tone: typeof tone === 'number' ? tone : 0,
                };
            }),
        ],
    };
}

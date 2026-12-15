export const FOG_FADE_SECONDS = 1.2;
export function createFogFade() {
    let ends = null;
    return {
        start(time) {
            if (ends === null)
                ends = time + FOG_FADE_SECONDS;
        },
        reset() {
            ends = null;
        },
        level(time) {
            if (ends === null)
                return 1;
            const left = (ends - time) / FOG_FADE_SECONDS;
            return left >= 1 ? 1 : left > 0 ? left : 0;
        },
        get fading() {
            return ends !== null;
        },
    };
}

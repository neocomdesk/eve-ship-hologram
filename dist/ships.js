const NEBULA_FACES = 6;
const folder = (url) => (url.endsWith('/') ? url : `${url}/`);
export function folders({ baseUrl, backdropUrl }) {
    const base = folder(baseUrl);
    return { baseUrl: base, backdropUrl: folder(backdropUrl ?? `${base}backdrop/`) };
}
function backdropOf({ backdropUrl }) {
    return {
        nebula: Array.from({ length: NEBULA_FACES }, (_, i) => `${backdropUrl}nebula-${i}.webp`),
        grid: `${backdropUrl}grid.webp`,
        studio: Array.from({ length: NEBULA_FACES }, (_, i) => `${backdropUrl}studio-${i}.webp`),
        sky: (name) => Array.from({ length: NEBULA_FACES }, (_, i) => `${backdropUrl}sky-${name}-${i}.webp`),
    };
}
function hullFiles(baseUrl, { mesh, normalMaps }) {
    return {
        mesh: `${baseUrl}hulls/${mesh}.hull`,
        normalMaps: normalMaps.map((file) => `${baseUrl}normals/${file}.webp`),
    };
}
export function readHologram(index, given) {
    const urls = folders(given);
    return {
        ship(typeId) {
            const name = index.types[typeId];
            const hull = name === undefined ? undefined : index.hulls[name];
            return hull && hullFiles(urls.baseUrl, hull);
        },
        files: (named) => hullFiles(urls.baseUrl, named),
        bodies(typeId) {
            const hull = index.types[typeId];
            const list = hull === undefined ? undefined : index.bodies?.[hull];
            return hull === undefined || list === undefined ? undefined : { hull, list };
        },
        backdrop: backdropOf(urls),
    };
}
export function shipFiles(index, given) {
    const urls = folders(given);
    const backdrop = backdropOf(urls);
    return [
        ...new Set([
            `${urls.baseUrl}ships.json`,
            ...backdrop.nebula,
            backdrop.grid,
            ...Object.values(index.hulls).flatMap((hull) => {
                const { mesh, normalMaps } = hullFiles(urls.baseUrl, hull);
                return [mesh, ...normalMaps];
            }),
        ]),
    ];
}
export async function fetchShipIndex(baseUrl) {
    const response = await fetch(`${baseUrl}ships.json`);
    if (!response.ok)
        throw new Error(`ships.json: ${response.status}`);
    return (await response.json());
}

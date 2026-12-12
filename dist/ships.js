const NEBULA_FACES = 6;
function backdropOf({ baseUrl, backdropUrl = `${baseUrl}backdrop/` }) {
    return {
        nebula: Array.from({ length: NEBULA_FACES }, (_, i) => `${backdropUrl}nebula-${i}.webp`),
        grid: `${backdropUrl}grid.webp`,
    };
}
function hullFiles(baseUrl, { mesh, normalMaps }) {
    return {
        mesh: `${baseUrl}hulls/${mesh}.hull`,
        normalMaps: normalMaps.map((file) => `${baseUrl}normals/${file}.webp`),
    };
}
export function readHologram(index, urls) {
    return {
        ship(typeId) {
            const name = index.types[typeId];
            const hull = name === undefined ? undefined : index.hulls[name];
            return hull && hullFiles(urls.baseUrl, hull);
        },
        backdrop: backdropOf(urls),
    };
}
export function shipFiles(index, urls) {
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

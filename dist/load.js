import { dropFloatingPieces } from "./floatingPieces.js";
import { unpackHull } from "./hull.js";
export async function loadFiles(hologram, typeId, signal) {
    const ship = hologram.ship(typeId);
    if (ship === undefined)
        throw new Error(`No hologram for type ${typeId}`);
    const load = async (url) => {
        const response = await fetch(url, { signal });
        if (!response.ok)
            throw new Error(`${url}: ${response.status}`);
        return response;
    };
    const bitmaps = [];
    let failed = false;
    const loadImage = async (url) => {
        const bitmap = await createImageBitmap(await (await load(url)).blob(), {
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none',
        });
        if (failed)
            bitmap.close();
        else
            bitmaps.push(bitmap);
        return bitmap;
    };
    const loadHull = async () => {
        const packed = (await load(ship.mesh)).body.pipeThrough(new DecompressionStream('gzip'));
        return unpackHull(await new Response(packed).arrayBuffer());
    };
    try {
        const [whole, normalMaps, nebula, grid] = await Promise.all([
            loadHull(),
            Promise.all(ship.normalMaps.map(loadImage)),
            Promise.all(hologram.backdrop.nebula.map(loadImage)),
            loadImage(hologram.backdrop.grid),
        ]);
        return { hull: dropFloatingPieces(whole), whole, normalMaps, nebula, grid };
    }
    catch (error) {
        failed = true;
        for (const bitmap of bitmaps)
            bitmap.close();
        throw error;
    }
}

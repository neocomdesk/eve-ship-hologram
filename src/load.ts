import { dropFloatingPieces, type ShownHull } from './floatingPieces.ts';
import { unpackHull, type Hull } from './hull.ts';
import type { ShipSet } from './ships.ts';
export interface Files {
  hull: ShownHull;
  whole: Hull;
  normalMaps: ImageBitmap[];
  nebula: Promise<ImageBitmap[]>;
  grid: ImageBitmap;
}
export async function loadFaces(urls: string[], signal: AbortSignal): Promise<ImageBitmap[]> {
  const settled = await Promise.allSettled(
    urls.map(async (url) => {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return createImageBitmap(await response.blob(), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      });
    })
  );
  const faces = settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  const failed = settled.find((result) => result.status === 'rejected');
  if (failed) {
    for (const bitmap of faces) bitmap.close();
    throw failed.reason;
  }
  return faces;
}
export function closeFiles({ normalMaps, grid, nebula }: Files) {
  for (const bitmap of [...normalMaps, grid]) bitmap.close();
  void nebula.then(
    (faces) => faces.forEach((face) => face.close()),
    () => undefined
  );
}
export async function loadFiles(
  hologram: ShipSet,
  typeId: number,
  signal: AbortSignal,
  sky = true
): Promise<Files> {
  const ship = hologram.ship(typeId);
  if (ship === undefined) throw new Error(`No hologram for type ${typeId}`);
  const load = async (url: string) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response;
  };
  const bitmaps: ImageBitmap[] = [];
  let failed = false;
  const loadImage = async (url: string) => {
    const bitmap = await createImageBitmap(await (await load(url)).blob(), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
    if (failed) bitmap.close();
    else bitmaps.push(bitmap);
    return bitmap;
  };
  const loadHull = async () => {
    const packed = (await load(ship.mesh)).body!.pipeThrough(new DecompressionStream('gzip'));
    return unpackHull(await new Response(packed).arrayBuffer());
  };
  try {
    const [whole, normalMaps, grid] = await Promise.all([
      loadHull(),
      Promise.all(ship.normalMaps.map(loadImage)),
      loadImage(hologram.backdrop.grid),
    ]);
    const nebula = sky ? loadFaces(hologram.backdrop.nebula, signal) : Promise.resolve([]);
    return { hull: dropFloatingPieces(whole), whole, normalMaps, nebula, grid };
  } catch (error) {
    failed = true;
    for (const bitmap of bitmaps) bitmap.close();
    throw error;
  }
}

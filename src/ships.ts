const NEBULA_FACES = 6;

export interface ShipFiles {
  mesh: string;
  normalMaps: string[];
}

export interface ShipIndex {
  types: Record<string, string>;
  hulls: Record<string, ShipFiles>;
  bodies?: Record<string, string>;
}

export interface Backdrop {
  nebula: string[];
  grid: string;
  studio: string[];
  sky(name: string): string[];
}

export interface ShipSet {
  ship(typeId: number): ShipFiles | undefined;
  files(named: ShipFiles): ShipFiles;
  bodies(typeId: number): { hull: string; list: string } | undefined;
  backdrop: Backdrop;
}

export interface HologramUrls {
  baseUrl: string;
  backdropUrl?: string;
}

const folder = (url: string) => (url.endsWith('/') ? url : `${url}/`);

export function folders({ baseUrl, backdropUrl }: HologramUrls): Required<HologramUrls> {
  const base = folder(baseUrl);
  return { baseUrl: base, backdropUrl: folder(backdropUrl ?? `${base}backdrop/`) };
}

function backdropOf({ backdropUrl }: Required<HologramUrls>): Backdrop {
  return {
    nebula: Array.from({ length: NEBULA_FACES }, (_, i) => `${backdropUrl}nebula-${i}.webp`),
    grid: `${backdropUrl}grid.webp`,
    studio: Array.from({ length: NEBULA_FACES }, (_, i) => `${backdropUrl}studio-${i}.webp`),
    sky: (name) =>
      Array.from({ length: NEBULA_FACES }, (_, i) => `${backdropUrl}sky-${name}-${i}.webp`),
  };
}

function hullFiles(baseUrl: string, { mesh, normalMaps }: ShipFiles): ShipFiles {
  return {
    mesh: `${baseUrl}hulls/${mesh}.hull`,
    normalMaps: normalMaps.map((file) => `${baseUrl}normals/${file}.webp`),
  };
}

export function readHologram(index: ShipIndex, given: HologramUrls): ShipSet {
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

export function shipFiles(index: ShipIndex, given: HologramUrls): string[] {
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

export async function fetchShipIndex(baseUrl: string): Promise<ShipIndex> {
  const response = await fetch(`${baseUrl}ships.json`);
  if (!response.ok) throw new Error(`ships.json: ${response.status}`);
  return (await response.json()) as ShipIndex;
}

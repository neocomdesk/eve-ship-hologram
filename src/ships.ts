const NEBULA_FACES = 6;

export interface ShipFiles {
  mesh: string;
  normalMaps: string[];
}

export interface ShipIndex {
  types: Record<string, string>;
  hulls: Record<string, ShipFiles>;
}

export interface Backdrop {
  nebula: string[];
  grid: string;
}

export interface ShipSet {
  ship(typeId: number): ShipFiles | undefined;
  backdrop: Backdrop;
}

export interface HologramUrls {
  baseUrl: string;
  backdropUrl?: string;
}

function backdropOf({ baseUrl, backdropUrl = `${baseUrl}backdrop/` }: HologramUrls): Backdrop {
  return {
    nebula: Array.from({ length: NEBULA_FACES }, (_, i) => `${backdropUrl}nebula-${i}.webp`),
    grid: `${backdropUrl}grid.webp`,
  };
}

function hullFiles(baseUrl: string, { mesh, normalMaps }: ShipFiles): ShipFiles {
  return {
    mesh: `${baseUrl}hulls/${mesh}.hull`,
    normalMaps: normalMaps.map((file) => `${baseUrl}normals/${file}.webp`),
  };
}

export function readHologram(index: ShipIndex, urls: HologramUrls): ShipSet {
  return {
    ship(typeId) {
      const name = index.types[typeId];
      const hull = name === undefined ? undefined : index.hulls[name];
      return hull && hullFiles(urls.baseUrl, hull);
    },
    backdrop: backdropOf(urls),
  };
}

export function shipFiles(index: ShipIndex, urls: HologramUrls): string[] {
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

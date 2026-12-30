export const LOGO_SIZE = 512;
export const ALLIANCE_USAGE = 0;
export const CORPORATION_USAGE = 1;
export const BANNER_VERTEX_FLOATS = 9;

const ITEM_FLOATS = 14;
const LIGHT_FLOATS = 7;
const SEGMENT_DEGREES = 5;
const LUMA = [0.299, 0.587, 0.114];

export interface Emblems {
  allianceId?: number | null;
  corporationId?: number | null;
}

export interface LogoKinds {
  corporation: boolean;
  alliance: boolean;
}

export interface BannerLook<Texture> {
  maps: Texture[];
  layer1: number[];
  layer2: number[];
  scroll: number[];
  color: number[];
}

export interface Banners<Texture> extends BannerLook<Texture> {
  items: number[][];
  lights: number[][];
  inners: number[];
}

export type Logos = (ImageBitmap | null)[];

const numbers = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) && value.length === length && value.every((one) => Number.isFinite(one));

const rows = (value: unknown, length: number): number[][] =>
  Array.isArray(value) ? value.filter((row): row is number[] => numbers(row, length)) : [];

export function readBanners(look: unknown, entry: unknown): Banners<string> | null {
  const { maps, layer1, layer2, scroll, color } = (look ?? {}) as Partial<BannerLook<string>>;
  const { items, lights, inners } = (entry ?? {}) as Partial<Banners<string>>;
  if (!Array.isArray(maps) || maps.length !== 3 || !maps.every((map) => typeof map === 'string'))
    return null;
  if (!numbers(layer1, 4) || !numbers(layer2, 4) || !numbers(scroll, 4) || !numbers(color, 3))
    return null;
  const read = rows(items, ITEM_FLOATS);
  if (read.length === 0) return null;
  const lit = rows(lights, LIGHT_FLOATS);
  return {
    maps,
    layer1,
    layer2,
    scroll,
    color,
    items: read,
    lights: lit,
    inners: numbers(inners, lit.length) ? inners : lit.map(() => 0),
  };
}

export function logoKinds(banners: Banners<string> | null): LogoKinds {
  const shows = (usage: number) => banners?.items.some((item) => item[0] === usage) ?? false;
  return { corporation: shows(CORPORATION_USAGE), alliance: shows(ALLIANCE_USAGE) };
}

export function logoUrls({ allianceId, corporationId }: Emblems): (string | null)[] {
  const url = (kind: string, id: number | null | undefined) =>
    Number.isInteger(id) && (id as number) > 0
      ? `https://images.evetech.net/${kind}/${id}/logo?size=${LOGO_SIZE}`
      : null;
  return [url('alliances', allianceId), url('corporations', corporationId)];
}

export function loadLogos(emblems: Emblems, signal: AbortSignal): Promise<Logos> {
  return Promise.all(
    logoUrls(emblems).map(async (url) => {
      if (url === null) return null;
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) return null;
        return await createImageBitmap(await response.blob(), {
          colorSpaceConversion: 'none',
          premultiplyAlpha: 'none',
        });
      } catch {
        return null;
      }
    })
  );
}

type Vec = [number, number, number];

interface Corner {
  at: Vec;
  normal: Vec;
  uv: [number, number];
}

function turned([x, y, z, w]: number[], [a, b, c]: Vec): Vec {
  const cx = y! * c - z! * b + w! * a;
  const cy = z! * a - x! * c + w! * b;
  const cz = x! * b - y! * a + w! * c;
  return [
    a + 2 * (y! * cz - z! * cy),
    b + 2 * (z! * cx - x! * cz),
    c + 2 * (x! * cy - y! * cx),
  ];
}

const half = (degrees: number) => ((Math.min(degrees, 180) / 180) * Math.PI) / 2;
const steps = (degrees: number) => 1 + Math.floor(Math.min(degrees, 180) / SEGMENT_DEGREES);

function surface(angleX: number, angleY: number) {
  const bentX = angleX > 0;
  const bentY = angleY > 0;
  const across = bentX ? steps(angleX) : 1;
  const down = bentY ? steps(angleY) : 1;
  const scaleX = bentX ? 0.5 / Math.sin(half(angleX)) : 1;
  const scaleY = bentY ? 0.5 / Math.sin(half(angleY)) : 1;
  const corner = (i: number, j: number): Corner => {
    const uv: [number, number] = [i / across, j / down];
    const turnX = bentX ? half(angleX) * (2 * uv[0] - 1) : 0;
    const turnY = bentY ? half(angleY) * (2 * uv[1] - 1) + Math.PI / 2 : Math.PI / 2;
    const [sinX, cosX, sinY, cosY] = [
      Math.sin(turnX),
      Math.cos(turnX),
      Math.sin(turnY),
      Math.cos(turnY),
    ];
    if (bentX && bentY) {
      const deep = Math.min(scaleX, scaleY);
      return {
        uv,
        at: [sinX * sinY * scaleX, cosY * scaleY, (cosX * sinY - 1) * deep],
        normal: [(sinX * sinY) / scaleX, cosY / scaleY, (cosX * sinY) / deep],
      };
    }
    if (bentX)
      return {
        uv,
        at: [sinX * scaleX, 0.5 - uv[1], (cosX - 1) * scaleX],
        normal: [sinX / scaleX, 0, cosX / scaleX],
      };
    if (bentY)
      return {
        uv,
        at: [uv[0] - 0.5, cosY * scaleY, (sinY - 1) * scaleY],
        normal: [0, cosY / scaleY, sinY / scaleY],
      };
    return { uv, at: [uv[0] - 0.5, 0.5 - uv[1], 0], normal: [0, 0, 1] };
  };
  return { across, down, corner };
}

function addBanner(out: number[], item: number[]) {
  const [, px, py, pz, qx, qy, qz, qw, sx, sy, sz, angleX, angleY, part] = item as number[];
  const rotation = [qx!, qy!, qz!, qw!];
  const { across, down, corner } = surface(angleX!, angleY!);
  const push = (i: number, j: number) => {
    const { at, normal, uv } = corner(i, j);
    const placed = turned(rotation, [at[0] * sx!, at[1] * sy!, at[2] * sz!]);
    const facing = turned(rotation, [
      normal[0] / (sx || 1),
      normal[1] / (sy || 1),
      normal[2] / (sz || 1),
    ]);
    const length = Math.hypot(...facing) || 1;
    out.push(
      placed[0] + px!,
      placed[1] + py!,
      placed[2] + pz!,
      facing[0] / length,
      facing[1] / length,
      facing[2] / length,
      uv[0],
      uv[1],
      part!
    );
  };
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      push(i, j);
      push(i + 1, j);
      push(i, j + 1);
      push(i, j + 1);
      push(i + 1, j);
      push(i + 1, j + 1);
    }
}

export function bannerGeometry(items: readonly number[][]) {
  const out: number[] = [];
  const runs = [ALLIANCE_USAGE, CORPORATION_USAGE].map((usage) => {
    const first = out.length / BANNER_VERTEX_FLOATS;
    for (const item of items) if (item[0] === usage) addBanner(out, item);
    return { usage, first, count: out.length / BANNER_VERTEX_FLOATS - first };
  });
  return { data: new Float32Array(out), runs };
}

export function bannerLights(
  { lights, inners }: Pick<Banners<unknown>, 'lights' | 'inners'>,
  averages: readonly (readonly number[] | null)[]
): Pick<Banners<unknown>, 'lights' | 'inners'> {
  const worn = lights.map(([, , , , , , usage]) => (averages[usage!]?.[3] ?? 0) !== 0);
  const shown = lights.filter((_, i) => worn[i]);
  const lit = shown.map(([x, y, z, radius, level, saturation, usage]) => {
    const average = averages[usage!]!;
    const grey = LUMA.reduce((sum, weight, i) => sum + weight * average[i]!, 0);
    const hue = [0, 1, 2].map((i) =>
      Math.max(0, (grey + (average[i]! - grey) * saturation!) * level!)
    );
    return [x!, y!, z!, radius!, ...hue];
  });
  return { lights: lit, inners: inners.filter((_, i) => worn[i]) };
}

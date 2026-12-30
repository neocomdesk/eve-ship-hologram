import type { DesignLook } from './designs.ts';
import type { AreaColors, BodyPaint, SkinColors, SkinMaterial, SkinSource } from './skin.ts';

export interface SkinChoice {
  skinId: number;
  name: string;
  materialSetId: number;
}

export interface PatternLayer<Mask> {
  mask: Mask;
  modes: [u: number, v: number];
  source: number;
  targets: [number, number, number, number];
  material: SkinMaterial | null;
  rows: number[];
}

export interface Paint {
  colors: SkinColors | null;
  materials: (SkinMaterial | null)[] | null;
  parts: (string | null)[] | null;
  normals: Record<string, string>;
  surfaces: Record<string, string>;
  pattern: PatternLayer<string>[];
  look: Record<string, unknown> | null;
  design?: DesignLook;
}

interface PaintIndex {
  types?: Record<string, [skinId: number, name: string, materialSetId: number][]>;
  files?: Record<string, string>;
}

interface PaintFile {
  colors?: SkinColors;
  materials?: (SkinMaterial | null)[];
  parts?: Record<string, (string | null)[]>;
  normals?: Record<string, string>;
  surfaces?: Record<string, string>;
  looks?: Record<string, Record<string, unknown>>;
  pattern?: {
    layers?: unknown[];
    hulls?: Record<string, (number[] | null)[]>;
    hullMaterials?: Record<string, (SkinMaterial | null)[]>;
  };
}

const PATTERN_ROWS = 9;
const isNumbers = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) && value.length === length && value.every(Number.isFinite);

export function patternLayers(file: PaintFile['pattern'], hull: string): PatternLayer<string>[] {
  const places = file?.hulls?.[hull] ?? [];
  const own = file?.hullMaterials?.[hull] ?? [];
  return (file?.layers ?? []).flatMap((entry, i) => {
    const rows = places[i];
    if (!entry || typeof entry !== 'object' || !isNumbers(rows, PATTERN_ROWS)) return [];
    const { mask, modes, source, targets, material: shared } = entry as Record<string, unknown>;
    const material = own[i] ?? shared;
    const valid =
      typeof mask === 'string' &&
      isNumbers(modes, 2) &&
      Number.isInteger(source) &&
      isNumbers(targets, 4) &&
      ((source as number) < 4 || (material !== null && typeof material === 'object'));
    if (!valid) return [];
    return [
      {
        mask,
        modes: modes as [number, number],
        source: source as number,
        targets: targets as [number, number, number, number],
        material: (material as SkinMaterial | null) ?? null,
        rows,
      },
    ];
  });
}

export function wornColors(
  colors: SkinColors,
  materials: Paint['materials'],
  blocked: Record<string, number> = {}
): SkinColors {
  if (!materials) return colors;
  const worn = (area: AreaColors, mask = 0): AreaColors => ({
    glow: area.glow,
    materials: area.materials.map((material, i) =>
      mask & (1 << i) ? material : (materials[i] ?? material)
    ) as AreaColors['materials'],
  });
  const types = new Set([...Object.keys(colors.areas ?? {}), ...Object.keys(blocked)]);
  const areas = Object.fromEntries(
    [...types].map((type) => [type, worn(colors.areas?.[type] ?? colors, blocked[type])])
  );
  return { ...colors, ...worn(colors), ...(types.size > 0 ? { areas } : {}) };
}

function onBody(file: PaintFile, body: BodyPaint | undefined): PaintFile {
  if (!body) return file;
  const { hulls, hullMaterials, ...worn } = body;
  return {
    ...file,
    ...worn,
    ...(file.pattern ? { pattern: { ...file.pattern, hulls, hullMaterials } } : {}),
  };
}

export interface Paints {
  choices(typeId: number): Promise<SkinChoice[]>;
  paint(
    typeId: number,
    materialSetId: number,
    signal: AbortSignal,
    body?: SkinSource
  ): Promise<Paint | null>;
}

export function paintSource(skins: SkinSource): Paints {
  let index: Promise<PaintIndex | null> | null = null;
  const readIndex = () =>
    (index ??= skins
      .index()
      .then(async (skinIndex) => {
        const file = skinIndex?.paints;
        if (typeof file !== 'string') return null;
        const response = await fetch(`${skins.base}paints/${file}.json`);
        if (!response.ok) throw new Error(`paints/${file}.json: ${response.status}`);
        return (await response.json()) as PaintIndex;
      })
      .catch((error: unknown) => {
        index = null;
        throw error;
      }));
  return {
    async choices(typeId) {
      const list = (await readIndex())?.types?.[typeId] ?? [];
      return list.map(([skinId, name, materialSetId]) => ({ skinId, name, materialSetId }));
    },
    async paint(typeId, materialSetId, signal, body = skins) {
      const [skinIndex, paints] = await Promise.all([body.index(), readIndex()]);
      const [hull, faction] = skinIndex?.types[typeId] ?? [];
      const listed = paints?.types?.[typeId]?.some(([, , id]) => id === materialSetId);
      const file = paints?.files?.[materialSetId];
      if (hull === undefined || !listed || file === undefined) return null;
      const response = await fetch(`${skins.base}paints/${file}.json`, { signal });
      if (!response.ok) throw new Error(`paints/${file}.json: ${response.status}`);
      const worn = onBody(
        (await response.json()) as PaintFile,
        skinIndex?.bodyPaints?.[materialSetId]
      );
      return {
        colors: worn.colors ?? null,
        materials: Array.isArray(worn.materials) && worn.materials.length === 4 ? worn.materials : null,
        parts: worn.parts?.[`${hull}__${faction}`] ?? null,
        normals: worn.normals ?? {},
        surfaces: worn.surfaces ?? {},
        pattern: patternLayers(worn.pattern, hull),
        look: worn.looks?.[`${hull}__${faction}`] ?? null,
      };
    },
  };
}

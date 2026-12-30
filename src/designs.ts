import type { Paint, PatternLayer } from './paints.ts';
import { isFlat, patternRows } from './patternRows.ts';
import type { SkinMaterial, SkinSource } from './skin.ts';

export const PATTERN_BLENDS = ['normal', 'subtract', 'exclusion', 'nested', 'nested_inverted'] as const;
export type PatternBlend = (typeof PATTERN_BLENDS)[number];

interface Vector {
  x: number;
  y: number;
  z: number;
}

export interface DesignPattern {
  id: number;
  configuration: {
    projection: { slot1: boolean; slot2: boolean; slot3: boolean; slot4: boolean };
    transform: { position: Vector; rotation: Vector & { w: number }; scaling: Vector };
    mirrored: boolean;
  };
}

export interface SkinDesign {
  ship_type_id: number;
  layout: {
    slots: ReadonlyArray<{
      id: number;
      configuration: { nanocoating?: { id: number }; pattern?: DesignPattern };
    }>;
    pattern_blend_mode?: PatternBlend;
  };
}

interface PlacedPattern {
  id: number;
  slots: boolean[];
  position: number[];
  rotation: number[];
  scaling: number[];
  isMirrored: boolean;
}

export interface ParsedDesign {
  typeId: number;
  blend: PatternBlend;
  coats: Record<number, number>;
  patterns: Record<number, PlacedPattern>;
}

export type DesignRefusal =
  | 'malformed'
  | 'other-hull'
  | 'hull-takes-no-design'
  | 'no-designs'
  | 'unavailable'
  | 'hull-unpainted';
export type DesignGap = 'unknown-material' | 'unknown-pattern' | 'mask-unavailable';
export type DesignReport =
  | { result: 'drawn' }
  | { result: 'partial'; missing: DesignGap[] }
  | { result: 'refused'; reason: DesignRefusal };

export class DesignRefused extends Error {
  readonly reason: DesignRefusal;
  constructor(reason: DesignRefusal) {
    super(`design refused: ${reason}`);
    this.reason = reason;
  }
}

export interface DesignLook {
  blend: PatternBlend;
  dark: number;
  missing: DesignGap[];
}

export interface DesignFile {
  types: Record<string, number>;
  slots: Record<string, number[]>;
  materials: Record<string, SkinMaterial>;
  patterns: Record<string, { mask: string; modes: [u: number, v: number] }>;
}

const PAINT_SLOTS = [1, 2, 3, 4];
const TECH_SLOT = 4;
const PATTERN_SLOTS = [5, 7];
const PATTERN_COATS = [6, 8];
const PATTERN_SOURCE = 4;
const FIRST_MATERIAL_ONLY: readonly PatternBlend[] = ['subtract', 'exclusion'];
const BARE: SkinMaterial = { diffuse: [0, 0, 0], fresnel: [0, 0, 0], dust: [0, 0, 0], gloss: 0 };
const FARTHEST = 1e6;
const UNIT_SLACK = 0.01;

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError();
  return value as Fields;
};
const idOf = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) throw new TypeError();
  return value;
};
const flagOf = (value: unknown): boolean => {
  if (typeof value !== 'boolean') throw new TypeError();
  return value;
};
const numbersOf = (value: unknown, axes: readonly string[]): number[] => {
  const vector = fields(value);
  return axes.map((axis) => {
    const found = vector[axis];
    if (typeof found !== 'number' || !(Math.abs(found) <= FARTHEST)) throw new TypeError();
    return found;
  });
};

function patternOf(value: unknown): PlacedPattern {
  const pattern = fields(value);
  const { projection, transform, mirrored } = fields(pattern.configuration);
  const shown = fields(projection);
  const placed = fields(transform);
  const rotation = numbersOf(placed.rotation, ['x', 'y', 'z', 'w']);
  const scaling = numbersOf(placed.scaling, ['x', 'y', 'z']);
  if (Math.abs(Math.hypot(...rotation) - 1) > UNIT_SLACK || scaling.some(isFlat)) throw new TypeError();
  return {
    id: idOf(pattern.id),
    slots: PAINT_SLOTS.map((slot) => flagOf(shown[`slot${slot}`])),
    position: numbersOf(placed.position, ['x', 'y', 'z']),
    rotation,
    scaling,
    isMirrored: flagOf(mirrored),
  };
}

function read(value: unknown): ParsedDesign {
  const design = fields(value);
  const { slots, pattern_blend_mode: blend = 'normal' } = fields(design.layout);
  if (!Array.isArray(slots) || !PATTERN_BLENDS.includes(blend as PatternBlend)) throw new TypeError();
  const coats: Record<number, number> = {};
  const patterns: Record<number, PlacedPattern> = {};
  for (const entry of slots) {
    const { id, configuration } = fields(entry);
    const slot = idOf(id);
    const { nanocoating, pattern } = fields(configuration);
    if (slot in coats || slot in patterns) throw new TypeError();
    if (PATTERN_SLOTS.includes(slot)) patterns[slot] = patternOf(pattern);
    else if (PAINT_SLOTS.includes(slot) || PATTERN_COATS.includes(slot))
      coats[slot] = idOf(fields(nanocoating).id);
    else throw new TypeError();
  }
  return { typeId: idOf(design.ship_type_id), blend: blend as PatternBlend, coats, patterns };
}

export function parseDesign(value: unknown): ParsedDesign | null {
  try {
    return read(value);
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
}

function designLayers(
  { blend, coats, patterns }: ParsedDesign,
  file: DesignFile,
  order: number[],
  missing: Set<DesignGap>
) {
  const named = PATTERN_COATS.flatMap((slot) => coats[slot] ?? []);
  const layers: PatternLayer<string>[] = [];
  for (const [i, slot] of PATTERN_SLOTS.entries()) {
    const placed = patterns[slot];
    if (!placed) break;
    const projected = file.patterns[placed.id];
    const rows = patternRows(placed);
    const idle = i > 0 && FIRST_MATERIAL_ONLY.includes(blend);
    const coat = named[i];
    const material = idle || coat === undefined ? BARE : file.materials[coat];
    if (!projected) missing.add('unknown-pattern');
    if (!material) missing.add('unknown-material');
    if (!projected || !rows || !material) break;
    const targets: PatternLayer<string>['targets'] = [0, 0, 0, 0];
    placed.slots.forEach((on, at) => (targets[order[at]! - 1] = on ? 1 : 0));
    layers.push({ ...projected, source: PATTERN_SOURCE + i, targets, material, rows });
  }
  return layers;
}

export function designPaint(
  design: ParsedDesign,
  file: DesignFile,
  typeId: number,
  own: readonly SkinMaterial[]
): Paint {
  const order = file.slots[file.types[typeId] ?? ''];
  if (design.typeId !== typeId) throw new DesignRefused('other-hull');
  if (!order) throw new DesignRefused('hull-takes-no-design');
  const missing = new Set<DesignGap>();
  const materials = own.map((material, i) => {
    const coat = design.coats[order.indexOf(i + 1) + 1];
    if (coat === undefined) return material;
    if (!file.materials[coat]) missing.add('unknown-material');
    return file.materials[coat] ?? material;
  });
  const pattern = designLayers(design, file, order, missing);
  return {
    colors: null,
    materials,
    parts: null,
    normals: {},
    surfaces: {},
    pattern,
    look: null,
    design: { blend: design.blend, dark: order[TECH_SLOT - 1]! - 1, missing: [...missing] },
  };
}

export interface Designs {
  paint(typeId: number, design: unknown): Promise<Paint>;
}

export function designSource(skins: SkinSource): Designs {
  let file: Promise<DesignFile | null> | null = null;
  const readFile = () =>
    (file ??= skins
      .index()
      .then(async (index) => {
        if (typeof index?.designs !== 'string') return null;
        const response = await fetch(`${skins.base}paints/${index.designs}.json`);
        if (!response.ok) throw new Error(`paints/${index.designs}.json: ${response.status}`);
        return (await response.json()) as DesignFile;
      })
      .catch((error: unknown) => {
        file = null;
        throw error;
      }));
  return {
    async paint(typeId, value) {
      const design = parseDesign(value);
      if (!design) throw new DesignRefused('malformed');
      const [index, known] = await Promise.all([skins.index(), readFile()]);
      if (!known) throw new DesignRefused('no-designs');
      const own = index?.factions[index.types[typeId]?.[1] ?? '']?.materials;
      if (!own) throw new DesignRefused('hull-takes-no-design');
      return designPaint(design, known, typeId, own);
    },
  };
}

export function designReport(worn: DesignLook | null, refusal: DesignRefusal | null): DesignReport {
  if (!worn) return { result: 'refused', reason: refusal ?? 'hull-unpainted' };
  return worn.missing.length > 0
    ? { result: 'partial', missing: worn.missing }
    : { result: 'drawn' };
}

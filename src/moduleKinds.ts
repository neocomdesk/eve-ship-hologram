import type { TurretIndex } from './turrets.ts';

export const SHIP_KINDS = [
  'propulsion',
  'shieldBooster',
  'shieldHardener',
  'damageControl',
  'commandBurst',
  'cloak',
] as const;

export const BEAM_KINDS = [
  'remoteRepair',
  'capacitor',
  'electronicWarfare',
  'remoteBooster',
  'scanner',
  'entosis',
] as const;

export const TOOL_KINDS = ['mining', 'tractorBeam', 'salvager', 'missiles'] as const;

export type ToolKind = (typeof TOOL_KINDS)[number];
export type ShipKind = (typeof SHIP_KINDS)[number];
export type BeamKind = (typeof BEAM_KINDS)[number];

const RUN_KINDS = [...SHIP_KINDS, ...BEAM_KINDS];

const TANK = 'tank';
const CLOAK_STARTS = 'cloakStarts';
const SHIELD = 'shield';
const SHIELD_KINDS: readonly (ShipKind | BeamKind)[] = ['shieldBooster', 'shieldHardener'];

export interface KnownModule {
  id: number;
  kind: ShipKind | BeamKind;
  cycle: number;
  look: string | null;
  file: string | null;
  starts?: string;
}

export function knownModules(
  index: TurretIndex | null,
  modules: Iterable<number>
): KnownModule[] {
  const { kinds, cycles, looks, files } = index?.modules ?? {};
  return [...new Set(modules)].flatMap((id): KnownModule[] => {
    const kind = RUN_KINDS.find((name) => kinds?.[name]?.includes(id));
    if (!kind) return [];
    const cycle = cycles?.[id] ?? 0;
    if (kind === 'propulsion') return [{ id, kind, cycle, look: null, file: null }];
    const shields = SHIELD_KINDS.includes(kind);
    const look = shields ? SHIELD : looks?.[id];
    const file = files?.[shields ? TANK : (look ?? '')];
    if (!look || !file) return [];
    if (kind !== 'cloak') return [{ id, kind, cycle, look, file }];
    const starts = files?.[CLOAK_STARTS];
    return starts ? [{ id, kind, cycle, look, file, starts }] : [];
  });
}

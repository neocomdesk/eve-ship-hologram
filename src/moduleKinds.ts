import type { TurretIndex } from './turrets.ts';

export const SHIP_KINDS = [
  'propulsion',
  'shieldBooster',
  'shieldHardener',
  'armorHardener',
  'damageControl',
  'commandBurst',
  'cloak',
] as const;

export const TOOL_KINDS = ['mining', 'tractorBeam', 'salvager', 'missiles'] as const;

export type ToolKind = (typeof TOOL_KINDS)[number];
export type ShipKind = (typeof SHIP_KINDS)[number];

const TANK = 'tank';
const CLOAK_STARTS = 'cloakStarts';
const TANK_LOOKS: Partial<Record<ShipKind, 'shield' | 'armor'>> = {
  shieldBooster: 'shield',
  shieldHardener: 'shield',
  armorHardener: 'armor',
};

export interface KnownModule {
  id: number;
  kind: ShipKind;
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
    const kind = SHIP_KINDS.find((name) => kinds?.[name]?.includes(id));
    if (!kind) return [];
    const cycle = cycles?.[id] ?? 0;
    if (kind === 'propulsion') return [{ id, kind, cycle, look: null, file: null }];
    const tank = TANK_LOOKS[kind];
    const look = tank ?? looks?.[id];
    const file = files?.[tank ? TANK : (look ?? '')];
    if (!look || !file) return [];
    if (kind !== 'cloak') return [{ id, kind, cycle, look, file }];
    const starts = files?.[CLOAK_STARTS];
    return starts ? [{ id, kind, cycle, look, file, starts }] : [];
  });
}

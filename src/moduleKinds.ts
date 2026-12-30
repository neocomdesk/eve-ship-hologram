import type { TurretIndex } from './turrets.ts';

export const SHIP_KINDS = [
  'propulsion',
  'shieldBooster',
  'shieldHardener',
  'armorHardener',
  'damageControl',
  'commandBurst',
] as const;

export const TOOL_KINDS = ['mining', 'tractorBeam', 'salvager'] as const;

export type ToolKind = (typeof TOOL_KINDS)[number];
export type ShipKind = (typeof SHIP_KINDS)[number];

const TANK = 'tank';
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
    return look && file ? [{ id, kind, cycle, look, file }] : [];
  });
}

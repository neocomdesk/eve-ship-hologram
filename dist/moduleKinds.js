export const SHIP_KINDS = [
    'propulsion',
    'shieldBooster',
    'shieldHardener',
    'damageControl',
    'commandBurst',
    'cloak',
];
export const BEAM_KINDS = [
    'remoteRepair',
    'capacitor',
    'electronicWarfare',
    'remoteBooster',
    'scanner',
    'entosis',
];
export const TOOL_KINDS = ['mining', 'tractorBeam', 'salvager', 'missiles'];
const RUN_KINDS = [...SHIP_KINDS, ...BEAM_KINDS];
const TANK = 'tank';
const CLOAK_STARTS = 'cloakStarts';
const SHIELD = 'shield';
const SHIELD_KINDS = ['shieldBooster', 'shieldHardener'];
export function knownModules(index, modules) {
    const { kinds, cycles, looks, files } = index?.modules ?? {};
    return [...new Set(modules)].flatMap((id) => {
        const kind = RUN_KINDS.find((name) => kinds?.[name]?.includes(id));
        if (!kind)
            return [];
        const cycle = cycles?.[id] ?? 0;
        if (kind === 'propulsion')
            return [{ id, kind, cycle, look: null, file: null }];
        const shields = SHIELD_KINDS.includes(kind);
        const look = shields ? SHIELD : looks?.[id];
        const file = files?.[shields ? TANK : (look ?? '')];
        if (!look || !file)
            return [];
        if (kind !== 'cloak')
            return [{ id, kind, cycle, look, file }];
        const starts = files?.[CLOAK_STARTS];
        return starts ? [{ id, kind, cycle, look, file, starts }] : [];
    });
}

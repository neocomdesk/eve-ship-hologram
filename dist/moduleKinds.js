export const SHIP_KINDS = [
    'propulsion',
    'shieldBooster',
    'shieldHardener',
    'armorHardener',
    'damageControl',
    'commandBurst',
];
export const TOOL_KINDS = ['mining', 'tractorBeam', 'salvager'];
const TANK = 'tank';
const TANK_LOOKS = {
    shieldBooster: 'shield',
    shieldHardener: 'shield',
    armorHardener: 'armor',
};
export function knownModules(index, modules) {
    const { kinds, cycles, looks, files } = index?.modules ?? {};
    return [...new Set(modules)].flatMap((id) => {
        const kind = SHIP_KINDS.find((name) => kinds?.[name]?.includes(id));
        if (!kind)
            return [];
        const cycle = cycles?.[id] ?? 0;
        if (kind === 'propulsion')
            return [{ id, kind, cycle, look: null, file: null }];
        const tank = TANK_LOOKS[kind];
        const look = tank ?? looks?.[id];
        const file = files?.[tank ? TANK : (look ?? '')];
        return look && file ? [{ id, kind, cycle, look, file }] : [];
    });
}

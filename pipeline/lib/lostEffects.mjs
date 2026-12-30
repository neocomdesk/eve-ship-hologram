import { isGun, toolKind } from './hologramWeapons.mjs';

export function lostEffects({ tables, files, models, looks, written }) {
  const armed = [...files].filter(([id]) => isGun(tables, id) || toolKind(tables, id));
  const groups = Map.groupBy(armed, ([id]) => tables.types.get(id).groupID);
  const lost = [];
  for (const [group, rows] of groups) {
    const graphics = new Set(rows.map(([, graphic]) => graphic));
    if ([...graphics].some((graphic) => models.get(graphic)?.weapon)) continue;
    const name = tables.groups.get(group)?.name?.en ?? `group ${group}`;
    lost.push(
      `no ${name} fires any more: none of its ${graphics.size} turret models has a firing effect`
    );
  }
  const kept = new Set(written);
  return [
    ...lost,
    ...looks.filter((look) => !kept.has(look)).map((look) => `the module look ${look} was not written`),
  ];
}

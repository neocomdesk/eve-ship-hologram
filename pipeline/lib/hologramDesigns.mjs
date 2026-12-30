const PATTERN = 2;
const MATERIALS = [1, 3];
const EDGES = { repeat: 0, 'clamp-to-edge': 1, 'clamp-to-border': 2 };
const SLOTS = [1, 2, 3, 4];

export function designComponents(rows) {
  const materials = new Map();
  const patterns = new Map();
  const problems = [];
  for (const { _key: id, category, resourceFile, projectionTypeU, projectionTypeV } of rows) {
    const modes = [EDGES[projectionTypeU], EDGES[projectionTypeV]];
    const record = /([^/]+)\.red$/.exec(resourceFile ?? '')?.[1].toLowerCase();
    if (category === PATTERN && resourceFile && !modes.includes(undefined))
      patterns.set(id, { mask: resourceFile, modes });
    else if (MATERIALS.includes(category) && record) materials.set(id, record);
    else problems.push(`SKINR component ${id}: not a material or pattern the build knows, so designs go without it`);
  }
  return { materials, patterns, problems };
}

export function designSlots(rows) {
  return Object.fromEntries(
    rows.flatMap(({ _key: faction, _value: pairs }) => {
      const byId = new Map(pairs.map(({ slotID, materialID }) => [slotID, materialID]));
      const materials = SLOTS.map((slot) => byId.get(slot));
      return SLOTS.every((index) => materials.includes(index)) ? [[faction, materials]] : [];
    })
  );
}

export function designTypes({ built, types, slots, configurations }) {
  const barred = new Set(
    configurations.flatMap(({ config, ships }) => (config ? [] : (ships ?? [])))
  );
  return Object.fromEntries(
    built.flatMap((type) => {
      const faction = types.get(type)?.factionID;
      return faction in slots && !barred.has(type) ? [[type, faction]] : [];
    })
  );
}

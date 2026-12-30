const PATTERN_ROWS = 9;
const isNumbers = (value, length) => Array.isArray(value) && value.length === length && value.every(Number.isFinite);
export function patternLayers(file, hull) {
    const places = file?.hulls?.[hull] ?? [];
    const own = file?.hullMaterials?.[hull] ?? [];
    return (file?.layers ?? []).flatMap((entry, i) => {
        const rows = places[i];
        if (!entry || typeof entry !== 'object' || !isNumbers(rows, PATTERN_ROWS))
            return [];
        const { mask, modes, source, targets, material: shared } = entry;
        const material = own[i] ?? shared;
        const valid = typeof mask === 'string' &&
            isNumbers(modes, 2) &&
            Number.isInteger(source) &&
            isNumbers(targets, 4) &&
            (source < 4 || (material !== null && typeof material === 'object'));
        if (!valid)
            return [];
        return [
            {
                mask,
                modes: modes,
                source: source,
                targets: targets,
                material: material ?? null,
                rows,
            },
        ];
    });
}
export function wornColors(colors, materials, blocked = {}) {
    if (!materials)
        return colors;
    const worn = (area, mask = 0) => ({
        glow: area.glow,
        materials: area.materials.map((material, i) => mask & (1 << i) ? material : (materials[i] ?? material)),
    });
    const types = new Set([...Object.keys(colors.areas ?? {}), ...Object.keys(blocked)]);
    const areas = Object.fromEntries([...types].map((type) => [type, worn(colors.areas?.[type] ?? colors, blocked[type])]));
    return { ...colors, ...worn(colors), ...(types.size > 0 ? { areas } : {}) };
}
function onBody(file, body) {
    if (!body)
        return file;
    const { hulls, hullMaterials, ...worn } = body;
    return {
        ...file,
        ...worn,
        ...(file.pattern ? { pattern: { ...file.pattern, hulls, hullMaterials } } : {}),
    };
}
export function paintSource(skins) {
    let index = null;
    const readIndex = () => (index ??= skins
        .index()
        .then(async (skinIndex) => {
        const file = skinIndex?.paints;
        if (typeof file !== 'string')
            return null;
        const response = await fetch(`${skins.base}paints/${file}.json`);
        if (!response.ok)
            throw new Error(`paints/${file}.json: ${response.status}`);
        return (await response.json());
    })
        .catch((error) => {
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
            if (hull === undefined || !listed || file === undefined)
                return null;
            const response = await fetch(`${skins.base}paints/${file}.json`, { signal });
            if (!response.ok)
                throw new Error(`paints/${file}.json: ${response.status}`);
            const worn = onBody((await response.json()), skinIndex?.bodyPaints?.[materialSetId]);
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

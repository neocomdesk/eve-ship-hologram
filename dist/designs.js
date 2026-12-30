import { patternRows } from "./patternRows.js";
export const PATTERN_BLENDS = ['normal', 'subtract', 'exclusion', 'nested', 'nested_inverted'];
const PAINT_SLOTS = [1, 2, 3, 4];
const TECH_SLOT = 4;
const PATTERN_SLOTS = [5, 7];
const PATTERN_COATS = [6, 8];
const PATTERN_SOURCE = 4;
const FIRST_MATERIAL_ONLY = ['subtract', 'exclusion'];
const BARE = { diffuse: [0, 0, 0], fresnel: [0, 0, 0], dust: [0, 0, 0], gloss: 0 };
const FARTHEST = 1e6;
const UNIT_SLACK = 0.01;
const fields = (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
        throw new TypeError();
    return value;
};
const idOf = (value) => {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0)
        throw new TypeError();
    return value;
};
const flagOf = (value) => {
    if (typeof value !== 'boolean')
        throw new TypeError();
    return value;
};
const numbersOf = (value, axes) => {
    const vector = fields(value);
    return axes.map((axis) => {
        const found = vector[axis];
        if (typeof found !== 'number' || !(Math.abs(found) <= FARTHEST))
            throw new TypeError();
        return found;
    });
};
function patternOf(value) {
    const pattern = fields(value);
    const { projection, transform, mirrored } = fields(pattern.configuration);
    const shown = fields(projection);
    const placed = fields(transform);
    const rotation = numbersOf(placed.rotation, ['x', 'y', 'z', 'w']);
    const scaling = numbersOf(placed.scaling, ['x', 'y', 'z']);
    if (Math.abs(Math.hypot(...rotation) - 1) > UNIT_SLACK || scaling.includes(0))
        throw new TypeError();
    return {
        id: idOf(pattern.id),
        slots: PAINT_SLOTS.map((slot) => flagOf(shown[`slot${slot}`])),
        position: numbersOf(placed.position, ['x', 'y', 'z']),
        rotation,
        scaling,
        isMirrored: flagOf(mirrored),
    };
}
function read(value) {
    const design = fields(value);
    const { slots, pattern_blend_mode: blend = 'normal' } = fields(design.layout);
    if (!Array.isArray(slots) || !PATTERN_BLENDS.includes(blend))
        throw new TypeError();
    const coats = {};
    const patterns = {};
    for (const entry of slots) {
        const { id, configuration } = fields(entry);
        const slot = idOf(id);
        const { nanocoating, pattern } = fields(configuration);
        if (slot in coats || slot in patterns)
            throw new TypeError();
        if (PATTERN_SLOTS.includes(slot))
            patterns[slot] = patternOf(pattern);
        else if (PAINT_SLOTS.includes(slot) || PATTERN_COATS.includes(slot))
            coats[slot] = idOf(fields(nanocoating).id);
        else
            throw new TypeError();
    }
    return { typeId: idOf(design.ship_type_id), blend: blend, coats, patterns };
}
export function parseDesign(value) {
    try {
        return read(value);
    }
    catch (error) {
        if (error instanceof TypeError)
            return null;
        throw error;
    }
}
function designLayers({ blend, coats, patterns }, file, order) {
    const named = PATTERN_COATS.flatMap((slot) => coats[slot] ?? []);
    const layers = [];
    for (const [i, slot] of PATTERN_SLOTS.entries()) {
        const placed = patterns[slot];
        const projected = placed && file.patterns[placed.id];
        const rows = placed && patternRows(placed);
        const idle = i > 0 && FIRST_MATERIAL_ONLY.includes(blend);
        const coat = named[i];
        const material = idle || coat === undefined ? BARE : file.materials[coat];
        if (!projected || !rows || !material)
            break;
        const targets = [0, 0, 0, 0];
        placed.slots.forEach((on, at) => (targets[order[at] - 1] = on ? 1 : 0));
        layers.push({ ...projected, source: PATTERN_SOURCE + i, targets, material, rows });
    }
    return layers;
}
export function designPaint(design, file, typeId, own) {
    const order = file.slots[file.types[typeId] ?? ''];
    if (design.typeId !== typeId || !order)
        return null;
    const materials = own.map((material, i) => {
        const coat = design.coats[order.indexOf(i + 1) + 1];
        return (coat === undefined ? undefined : file.materials[coat]) ?? material;
    });
    return {
        colors: null,
        materials,
        parts: null,
        normals: {},
        surfaces: {},
        pattern: designLayers(design, file, order),
        look: null,
        design: { blend: design.blend, dark: order[TECH_SLOT - 1] - 1 },
    };
}
export function designSource(skins) {
    let file = null;
    const readFile = () => (file ??= skins
        .index()
        .then(async (index) => {
        if (typeof index?.designs !== 'string')
            return null;
        const response = await fetch(`${skins.base}paints/${index.designs}.json`);
        if (!response.ok)
            throw new Error(`paints/${index.designs}.json: ${response.status}`);
        return (await response.json());
    })
        .catch((error) => {
        file = null;
        throw error;
    }));
    return {
        async paint(typeId, value) {
            const design = parseDesign(value);
            if (!design)
                return null;
            const [index, known] = await Promise.all([skins.index(), readFile()]);
            const own = index?.factions[index.types[typeId]?.[1] ?? '']?.materials;
            return known && own ? designPaint(design, known, typeId, own) : null;
        },
    };
}

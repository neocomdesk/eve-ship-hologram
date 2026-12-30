import { readDistortion } from "./distortion.js";
import { isLines } from "./lines.js";
import { isTraffic } from "./traffic.js";
import { sum } from "./math.js";
import { isMotion, packedMotion } from "./motion.js";
import { scrolled } from "./planes.js";
export const EFFECT_VERTEX_FLOATS = 8;
export const FLARE_FLOATS = 20;
const FRAME_FLOATS = 9;
const PULSE_FLOATS = 7;
const MAPS = 3;
const MASK = 2;
export const layersOf = ({ layers, alphaLayers = [], moreLayers = [], shadedLayers = [], insideLayers = [], cubeLayers = [], volumeLayers = [], }) => [
    ...layers,
    ...alphaLayers,
    ...moreLayers,
    ...shadedLayers,
    ...insideLayers,
    ...cubeLayers,
    ...volumeLayers,
];
export const texturesOf = (set) => [
    ...layersOf(set).flatMap(layerMaps),
    ...(set.traffic ?? []).map((flight) => flight.map),
    ...(set.lines ?? []).map((line) => line.map),
    ...(set.distortion?.layers.flatMap(({ maps }) => maps) ?? []),
];
export const layerMaps = ({ maps, second, glass, motion, cube, volume, }) => [
    ...maps,
    ...(cube?.maps ?? []),
    ...(volume?.maps ?? []),
    ...(motion?.maps ?? []),
    ...(second?.maps ?? []),
    ...(glass?.maps ?? []),
];
const KINDS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const STOPPED = { speed: 0, colour: 0 };
export const warpWeight = (kind, warp, siege = 0, { speed, colour } = STOPPED) => [
    1,
    1 - warp,
    warp,
    1 - siege,
    siege,
    (1 - speed) * (1 - siege),
    speed * (1 - colour),
    speed * colour,
    siege * (1 - speed),
][kind] ?? 1;
export const withSpares = (sets) => sets.flatMap(({ spares, ...set }) => (spares ? [set, { ...spares, group: set.group }] : [set]));
const numbers = (value) => Array.isArray(value) && value.every((part) => typeof part === 'number');
const listOf = (value, fits) => Array.isArray(value) && value.every(fits);
const HALF_LISTS = ['color', 'fresnel', 'transforms', 'scrolls'];
const LAYER_LISTS = ['frame', ...HALF_LISTS];
const LAYER_NUMBERS = ['mesh', 'first', 'count', 'facing', 'twoSided', 'clamp'];
function isMesh(value) {
    const mesh = value;
    return (typeof mesh === 'object' && mesh !== null && numbers(mesh.vertices) && numbers(mesh.indices));
}
function isPulse(value) {
    const { length, rows } = (value ?? {});
    return (typeof length === 'number' &&
        length > 0 &&
        listOf(rows, (row) => numbers(row) && row.length === PULSE_FLOATS) &&
        rows.length > 1);
}
const names = (value) => listOf(value, (map) => typeof map === 'string');
const GLASS_LISTS = { diffuse: 12, fresnel: 12, gloss: 4, glow: 3 };
function isGlass(value) {
    const glass = value;
    return (Object.entries(GLASS_LISTS).every(([name, length]) => {
        const list = glass?.[name];
        return numbers(list) && list.length === length;
    }) &&
        names(glass?.maps) &&
        glass.maps.length === 2);
}
function isHalf(value) {
    const half = value;
    return (typeof half?.alpha === 'number' &&
        HALF_LISTS.every((name) => numbers(half[name])) &&
        names(half.maps) &&
        half.maps.length === MAPS);
}
function isCube(value) {
    const cube = value;
    return numbers(cube?.warp) && cube.warp.length === 3 && names(cube.maps) && cube.maps.length === 6;
}
function isVolume(value) {
    const volume = value;
    return (numbers(volume?.tint) &&
        volume.tint.length === 8 &&
        numbers(volume.scrolls) &&
        volume.scrolls.length === 12 &&
        numbers(volume.center) &&
        typeof volume.size === 'number' &&
        names(volume.maps) &&
        volume.maps.length === 1);
}
function isLayer(value) {
    if (typeof value !== 'object' || value === null)
        return false;
    const layer = value;
    return (LAYER_NUMBERS.every((name) => typeof layer[name] === 'number') &&
        LAYER_LISTS.every((name) => numbers(layer[name])) &&
        names(layer.maps) &&
        (layer.lifted === undefined || typeof layer.lifted === 'number') &&
        (layer.perVertex === undefined || typeof layer.perVertex === 'number') &&
        (layer.second === undefined || isHalf(layer.second)) &&
        (layer.glass === undefined || isGlass(layer.glass)) &&
        (layer.motion === undefined || isMotion(layer.motion)) &&
        (layer.twoColor === undefined || (numbers(layer.twoColor) && layer.twoColor.length === 8)) &&
        (layer.haze === undefined || (numbers(layer.haze) && layer.haze.length === 12)) &&
        (layer.cube === undefined || isCube(layer.cube)) &&
        (layer.volume === undefined || isVolume(layer.volume)) &&
        (layer.axis === undefined || (numbers(layer.axis) && layer.axis.length === 3)) &&
        (layer.part === undefined || typeof layer.part === 'number') &&
        (layer.soft === undefined || numbers(layer.soft)) &&
        (layer.pulse === undefined || isPulse(layer.pulse)));
}
const isBlended = (value) => isLayer(value) && typeof value.alpha === 'number';
export function readEffectDraws(entry) {
    if (typeof entry !== 'object' || entry === null)
        return null;
    const { meshes, layers, alphaLayers = [], moreLayers = [], shadedLayers = [], insideLayers = [], cubeLayers = [], volumeLayers = [], traffic = [], lines = [], flares, halos = [], turned = [], gleams = [], } = entry;
    if (!listOf(meshes, isMesh) || !listOf(layers, isLayer))
        return null;
    if (!listOf(alphaLayers, isBlended) || !listOf(moreLayers, isLayer))
        return null;
    if (!listOf(shadedLayers, isLayer) || !listOf(insideLayers, isLayer))
        return null;
    if (!listOf(cubeLayers, isLayer) || !listOf(volumeLayers, isLayer))
        return null;
    if (!listOf(traffic, isTraffic) || !listOf(lines, isLines))
        return null;
    if (![flares, halos, turned, gleams].every((rows) => listOf(rows, numbers)))
        return null;
    const rows = { flares, halos, turned, gleams };
    const added = { cubeLayers, volumeLayers };
    const later = { alphaLayers, moreLayers, shadedLayers, insideLayers, ...added };
    const lists = { layers, ...later, traffic, lines, ...rows };
    const { distortion: bends, signals, flareLive, spares } = entry;
    const dark = readEffectDraws(spares);
    const distortion = readDistortion(bends);
    return {
        meshes,
        ...lists,
        ...(distortion ? { distortion } : {}),
        ...(Array.isArray(signals) ? { signals } : {}),
        ...(numbers(flareLive) ? { flareLive } : {}),
        ...(dark ? { spares: dark } : {}),
    };
}
function volume([a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0]) {
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}
const moving = ({ transforms, scrolls: still, drift: scrolls = still, }) => {
    const scroll = (from) => Float32Array.from({ length: MAPS * 2 }, (_, i) => scrolls[(i >> 1) * 4 + from + (i & 1)] ?? 0);
    return {
        transforms: Float32Array.from(transforms),
        rates: scroll(0),
        rests: scroll(2),
        offsets: new Float32Array(MAPS * 2),
    };
};
function packedHalf(half) {
    const [first, last, mask] = half?.maps ?? [];
    if (!half || first === undefined || last === undefined || mask === undefined)
        return null;
    return {
        alpha: half.alpha,
        maps: [first, last, mask],
        color: Float32Array.from(half.color),
        fresnel: Float32Array.from(half.fresnel),
        ...moving(half),
    };
}
function packedGlass(glass) {
    if (!glass)
        return null;
    return {
        maps: [glass.maps[0], glass.maps[1]],
        diffuse: Float32Array.from(glass.diffuse),
        fresnel: Float32Array.from(glass.fresnel),
        gloss: Float32Array.from(glass.gloss),
        glow: Float32Array.from(glass.glow),
    };
}
function packedCube(cube) {
    return cube ? { maps: cube.maps, warp: Float32Array.from(cube.warp) } : null;
}
function packedVolume(volume) {
    if (!volume)
        return null;
    const { maps, tint, scrolls, center, size } = volume;
    return {
        maps,
        tint: Float32Array.from(tint),
        scrolls: Float32Array.from(scrolls),
        center: Float32Array.from({ length: 3 }, (_, i) => center[i] ?? 0),
        round: center.length === 3,
        size,
    };
}
export function packEffects(given) {
    const sets = KINDS.flatMap((kind) => given.filter((set) => (set.warp ?? 0) === kind));
    const meshes = sets.flatMap((set) => set.meshes);
    const vertices = new Float32Array(sum(meshes.map((mesh) => mesh.vertices.length)));
    const indices = new Uint32Array(sum(meshes.map((mesh) => mesh.indices.length)));
    const layers = [];
    let vertexAt = 0;
    let indexAt = 0;
    for (const set of sets) {
        const firsts = set.meshes.map((mesh) => {
            const first = indexAt;
            const base = vertexAt / EFFECT_VERTEX_FLOATS;
            vertices.set(mesh.vertices, vertexAt);
            mesh.indices.forEach((index, i) => {
                indices[indexAt + i] = index + base;
            });
            vertexAt += mesh.vertices.length;
            indexAt += mesh.indices.length;
            return first;
        });
        for (const layer of layersOf(set)) {
            const start = firsts[layer.mesh];
            const [first, last = first, mask] = layer.maps.length === 2 ? [layer.maps[0], undefined, layer.maps[1]] : layer.maps;
            if (start === undefined || first === undefined || mask === undefined)
                continue;
            layers.push({
                first: start + layer.first,
                count: layer.count,
                facing: layer.facing,
                solid: layer.solid === 1,
                alpha: layer.alpha ?? 0,
                blended: (layer.alpha ?? 0) > 0 || (layer.second?.alpha ?? 0) > 0,
                twoSided: layer.twoSided === 1,
                mirrored: volume(layer.frame) < 0,
                inside: layer.inside === 1,
                clamp: layer.clamp === 1,
                single: layer.maps.length === 2 ? 1 : 0,
                part: layer.part ?? 0,
                warp: set.warp ?? 0,
                maps: [first, last, mask],
                frame: Float32Array.from(layer.frame.slice(0, FRAME_FLOATS)),
                origin: Float32Array.from(layer.frame.slice(FRAME_FLOATS)),
                color: Float32Array.from(layer.color),
                fresnel: Float32Array.from(layer.fresnel),
                ...moving(layer),
                perVertex: (layer.perVertex ?? layer.twoSided) === 1,
                lifted: layer.lifted === 1,
                second: packedHalf(layer.second),
                glass: packedGlass(layer.glass),
                motion: packedMotion(layer.motion),
                twoColor: layer.twoColor ? Float32Array.from(layer.twoColor) : null,
                axis: Float32Array.from(layer.axis ?? [0, 0, 0]),
                haze: layer.haze ? Float32Array.from(layer.haze) : null,
                cube: packedCube(layer.cube),
                volume: packedVolume(layer.volume),
                live: set.signals && layer.live ? { signals: set.signals, runs: layer.live } : null,
                pulse: layer.pulse ?? null,
                moves: layer.moves ?? null,
                far: layer.far ?? null,
                long: layer.long ?? null,
                place: layer.place ?? null,
                soft: Float32Array.from({ length: 4 }, (_, i) => layer.soft?.[i] ?? 0),
                frameNow: Float32Array.from(layer.frame.slice(0, FRAME_FLOATS)),
            });
        }
    }
    const flaresOf = (set) => [
        ...set.flares,
        ...(set.halos ?? []),
        ...(set.turned ?? []),
        ...(set.gleams ?? []),
    ];
    const flares = sets.flatMap(flaresOf);
    let row = 0;
    const flareLive = sets.flatMap((set) => {
        const first = row;
        row += flaresOf(set).length;
        const { signals, flareLive: runs } = set;
        return signals && runs ? [{ signals, runs, row: first }] : [];
    });
    return {
        vertices,
        indices,
        layers: [
            ...layers.filter(({ solid }) => solid),
            ...layers.filter(({ blended }) => blended),
            ...layers.filter(({ solid, blended }) => !solid && !blended),
        ],
        flares: Float32Array.from(flares.flatMap((flare) => Array.from({ length: FLARE_FLOATS }, (_, i) => flare[i] ?? 0))),
        flareCount: flares.length,
        flareLive,
        traffic: sets.flatMap((set) => (set.traffic ?? []).map((flight) => ({ ...flight, warp: set.warp ?? 0 }))),
        lines: sets.flatMap((set) => (set.lines ?? []).map((line) => ({ ...line, warp: set.warp ?? 0 }))),
        flareRuns: KINDS.map((kind) => sum(sets.filter((set) => (set.warp ?? 0) === kind).map((set) => flaresOf(set).length))),
    };
}
export function applyPulse({ pulse, frame, frameNow, fresnel, }, time) {
    if (pulse === null)
        return;
    const { length, rows } = pulse;
    const at = ((time % length) + length) % length;
    let next = 1;
    while (next < rows.length - 1 && rows[next][0] < at)
        next++;
    const [from, to] = [rows[next - 1], rows[next]];
    const along = Math.min(1, Math.max(0, (at - from[0]) / (to[0] - from[0] || 1)));
    const value = (field) => from[field] + (to[field] - from[field]) * along;
    for (let i = 0; i < frameNow.length; i++)
        frameNow[i] = frame[i] * value(1 + Math.trunc(i / 3));
    for (let i = 0; i < fresnel.length; i++)
        fresnel[i] = value(4 + i);
}
export function layerOffsets({ rates, rests, offsets, clamp, }, time) {
    scrolled(offsets, rates, time);
    for (let i = 0; i < offsets.length; i++) {
        if (clamp && i >= MASK * 2)
            offsets[i] = (rates[i] ?? 0) * time;
        offsets[i] = (offsets[i] ?? 0) + (rests[i] ?? 0);
    }
    return offsets;
}

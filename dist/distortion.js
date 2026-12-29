import { sum } from "./math.js";
export const DISTORTION_VERTEX_FLOATS = 14;
const FRAME_FLOATS = 9;
const LENGTHS = { frame: 12, factors: 4, fresnel: 3, transforms: 8, scrolls: 8 };
const numbers = (value) => Array.isArray(value) && value.every((part) => typeof part === 'number');
export function readDistortion(entry) {
    const { meshes, layers } = (entry ?? {});
    if (!Array.isArray(meshes) || !Array.isArray(layers))
        return null;
    if (!meshes.every((mesh) => numbers(mesh?.vertices) && numbers(mesh.indices)))
        return null;
    const fits = (layer) => ['mesh', 'first', 'count', 'facing'].every((name) => typeof layer?.[name] === 'number') &&
        Object.entries(LENGTHS).every(([name, length]) => {
            const list = layer[name];
            return numbers(list) && list.length === length;
        }) &&
        Array.isArray(layer.maps) &&
        layer.maps.length === 2 &&
        layer.maps.every((map) => typeof map === 'string') &&
        (layer.part === undefined || typeof layer.part === 'number') &&
        (layer.axis === undefined || (numbers(layer.axis) && layer.axis.length === 3));
    return layers.every(fits) ? { meshes, layers } : null;
}
function volume([a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0]) {
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}
export function packDistortion(given) {
    const meshes = given.flatMap((set) => set.meshes);
    const vertices = new Float32Array(sum(meshes.map((mesh) => mesh.vertices.length)));
    const indices = new Uint32Array(sum(meshes.map((mesh) => mesh.indices.length)));
    const layers = [];
    let vertexAt = 0;
    let indexAt = 0;
    for (const set of given) {
        const firsts = set.meshes.map((mesh) => {
            const first = indexAt;
            const base = vertexAt / DISTORTION_VERTEX_FLOATS;
            vertices.set(mesh.vertices, vertexAt);
            mesh.indices.forEach((index, i) => {
                indices[indexAt + i] = index + base;
            });
            vertexAt += mesh.vertices.length;
            indexAt += mesh.indices.length;
            return first;
        });
        for (const layer of set.layers) {
            const start = firsts[layer.mesh];
            const [normal, mask] = layer.maps;
            if (start === undefined || normal === undefined || mask === undefined)
                continue;
            const scroll = (from) => Float32Array.from([0, 1, 4, 5], (at) => layer.scrolls[at + from] ?? 0);
            layers.push({
                first: start + layer.first,
                count: layer.count,
                facing: layer.facing,
                part: layer.part ?? 0,
                warp: set.warp ?? 0,
                axis: Float32Array.from({ length: 3 }, (_, i) => layer.axis?.[i] ?? 0),
                mirrored: volume(layer.frame) < 0,
                maps: [normal, mask],
                frame: Float32Array.from(layer.frame.slice(0, FRAME_FLOATS)),
                origin: Float32Array.from(layer.frame.slice(FRAME_FLOATS)),
                factors: Float32Array.from(layer.factors),
                fresnel: Float32Array.from(layer.fresnel),
                transforms: Float32Array.from(layer.transforms),
                rates: scroll(0),
                rests: scroll(2),
                offsets: new Float32Array(4),
            });
        }
    }
    return { vertices, indices, layers };
}

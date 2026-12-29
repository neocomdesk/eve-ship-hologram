const FLOATING_TRIANGLES = 100;
const FLOATING_GAP = 0.03;
const STRIDE = 8;
function gap(a, b) {
    let widest = 0;
    for (let axis = 0; axis < 3; axis++) {
        widest = Math.max(widest, a.min[axis] - b.max[axis], b.min[axis] - a.max[axis]);
    }
    return widest;
}
function weld(data, vertices) {
    let capacity = 16;
    while (capacity < vertices * 2)
        capacity *= 2;
    const table = new Int32Array(capacity).fill(-1);
    const bits = new Int32Array(data.buffer, data.byteOffset, data.length);
    const spot = new Int32Array(vertices);
    let spots = 0;
    for (let i = 0; i < vertices; i++) {
        const at = i * STRIDE;
        const x = data[at];
        const y = data[at + 1];
        const z = data[at + 2];
        let slot = Math.imul(Math.imul(x === 0 ? 0 : bits[at], 73856093) ^
            Math.imul(y === 0 ? 0 : bits[at + 1], 19349663) ^
            Math.imul(z === 0 ? 0 : bits[at + 2], 83492791), 0x9e3779b1) >>> 8;
        for (;;) {
            slot &= capacity - 1;
            const found = table[slot];
            if (found < 0) {
                table[slot] = i;
                spot[i] = spots++;
                break;
            }
            const other = found * STRIDE;
            if (data[other] === x && data[other + 1] === y && data[other + 2] === z) {
                spot[i] = spot[found];
                break;
            }
            slot++;
        }
    }
    return [spot, spots];
}
export function dropFloatingPieces(hull, placings = [hull.vertexData]) {
    const { indices, vertices, vertexData: data } = hull;
    const [spot, spots] = weld(data, vertices);
    const parent = new Int32Array(spots);
    for (let i = 0; i < spots; i++)
        parent[i] = i;
    const root = (x) => {
        while (parent[x] !== x) {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        return x;
    };
    for (let i = 0; i < indices.length; i += 3) {
        const first = root(spot[indices[i]]);
        for (let corner = 1; corner < 3; corner++) {
            const other = root(spot[indices[i + corner]]);
            if (other !== first)
                parent[other] = first;
        }
    }
    const triangles = new Int32Array(spots);
    for (let i = 0; i < indices.length; i += 3)
        triangles[root(spot[indices[i]])]++;
    const pieceOf = new Int32Array(vertices);
    const numbered = new Int32Array(spots).fill(-1);
    const roots = [];
    for (let i = 0; i < vertices; i++) {
        const id = root(spot[i]);
        let piece = numbered[id];
        if (piece < 0) {
            piece = numbered[id] = roots.length;
            roots.push(id);
        }
        pieceOf[i] = piece;
    }
    const threshold = FLOATING_GAP * hull.size;
    const floatsIn = (placed) => {
        const pieces = roots.map((id) => ({
            triangles: triangles[id],
            min: [Infinity, Infinity, Infinity],
            max: [-Infinity, -Infinity, -Infinity],
        }));
        for (let i = 0; i < vertices; i++) {
            const piece = pieces[pieceOf[i]];
            for (let axis = 0; axis < 3; axis++) {
                const value = placed[i * STRIDE + axis];
                if (value < piece.min[axis])
                    piece.min[axis] = value;
                if (value > piece.max[axis])
                    piece.max[axis] = value;
            }
        }
        const adrift = new Set();
        pieces.forEach((piece, i) => {
            if (piece.triangles >= FLOATING_TRIANGLES)
                return;
            if (pieces.every((other) => other === piece || gap(piece, other) > threshold))
                adrift.add(roots[i]);
        });
        return adrift;
    };
    const [first, ...rest] = placings.map(floatsIn);
    const floating = new Set([...(first ?? [])].filter((id) => rest.every((set) => set.has(id))));
    if (floating.size === 0)
        return hull;
    const kept = [];
    const from = [];
    const parts = hull.parts.map(() => ({ triangles: 0 }));
    let triangle = 0;
    hull.parts.forEach(({ triangles }, part) => {
        for (let t = 0; t < triangles; t++, triangle++) {
            const base = triangle * 3;
            if (floating.has(root(spot[indices[base]])))
                continue;
            kept.push(indices[base], indices[base + 1], indices[base + 2]);
            from.push(triangle);
            parts[part].triangles += 1;
        }
    });
    const source = {
        triangles: Uint32Array.from(from),
        parts: hull.parts.map(({ triangles }) => triangles),
    };
    return { ...hull, indices: Uint32Array.from(kept), parts, source };
}

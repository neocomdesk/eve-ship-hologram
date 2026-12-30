import { addingLight, createDepthCopy, createProgram, createRow, createTexture, } from "./gl.js";
import { drawnQuads, STRETCH_SHADERS } from "./stretchShaders.js";
import { isWeaponKind, weaponMaps } from "./weaponKinds.js";
const DEPTH_UNIT = 5;
const CLAMPED = ['FalloffMap', 'StretchFalloffMap', 'ShotsMap'];
export function createStretchLayer(gl, { centre, size }) {
    const array = gl.createVertexArray();
    const copyDepth = createDepthCopy(gl);
    const kinds = new Map();
    const textures = new Map();
    const kindOf = (kind) => {
        const known = kinds.get(kind);
        if (known)
            return known;
        const program = createProgram(gl, STRETCH_SHADERS[kind]);
        gl.useProgram(program.program);
        weaponMaps(kind).forEach((name, unit) => gl.uniform1i(program.uniform(name), unit));
        gl.uniform1i(program.uniform('depth'), DEPTH_UNIT);
        gl.uniform1f(program.uniform('size'), size);
        const made = {
            program,
            at: {
                from: program.uniform('from'),
                to: program.uniform('to'),
                time: program.uniform('time'),
                roll: program.uniform('roll'),
                constants: program.uniform('constants[0]'),
            },
        };
        kinds.set(kind, made);
        return made;
    };
    const off = (point) => [0, 1, 2].map((axis) => point[axis] - centre[axis]);
    return {
        load({ weapon, maps }) {
            const { kind } = weapon.look;
            if (!isWeaponKind(kind) || textures.has(weapon))
                return;
            kindOf(kind);
            const names = weaponMaps(kind);
            textures.set(weapon, maps.map((map, i) => {
                const texture = Array.isArray(map) ? createRow(gl, map) : createTexture(gl, [map]);
                if (CLAMPED.includes(names[i])) {
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                }
                return texture;
            }));
        },
        draw(select, all, fill) {
            const shots = all.filter(({ weapon }) => isWeaponKind(weapon.look.kind));
            if (shots.length === 0 || fill <= 0)
                return;
            const { texture: depth, width, height } = copyDepth();
            addingLight(gl, true);
            gl.bindVertexArray(array);
            gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
            gl.bindTexture(gl.TEXTURE_2D, depth);
            let selected = null;
            for (const { weapon, to, stretches } of shots) {
                const { kind } = weapon.look;
                if (!isWeaponKind(kind))
                    continue;
                const { program, at } = kindOf(kind);
                if (selected?.program !== program) {
                    select(program);
                    selected = kindOf(kind);
                    gl.uniform2f(program.uniform('pixel'), 1 / width, 1 / height);
                    gl.uniform1f(program.uniform('shortSide'), Math.min(width, height));
                    gl.uniform1f(program.uniform('fill'), fill);
                }
                textures.get(weapon)?.forEach((texture, unit) => {
                    gl.activeTexture(gl.TEXTURE0 + unit);
                    gl.bindTexture(gl.TEXTURE_2D, texture);
                });
                gl.uniform3f(at.to, ...off(to));
                for (const { from, time, roll, constants, quads } of stretches) {
                    if (time < 0)
                        continue;
                    gl.uniform3f(at.from, ...off(from));
                    gl.uniform1f(at.time, time);
                    gl.uniform1f(at.roll, roll);
                    gl.uniform4fv(at.constants, constants);
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drawnQuads(kind, quads));
                }
            }
            gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
            gl.bindTexture(gl.TEXTURE_2D, null);
            addingLight(gl, false);
        },
    };
}

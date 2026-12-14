import { FOG_INSTANCE_FLOATS, packFog } from "./fog.js";
import { addingLight, createProgram, createTextureMemo } from "./gl.js";
import { fogShaders } from "./shaders.js";
const FLOAT_BYTES = 4;
const INSTANCE_BYTES = FOG_INSTANCE_FLOATS * FLOAT_BYTES;
const ATTRIBUTES = FOG_INSTANCE_FLOATS / 4;
export function createFogLayer(gl) {
    const fog = createProgram(gl, fogShaders);
    gl.useProgram(fog.program);
    gl.uniform1i(fog.uniform('flipbook'), 0);
    gl.uniform1i(fog.uniform('ramp'), 1);
    const at = {
        time: fog.uniform('time'),
        atlas: fog.uniform('atlas'),
        brightness: fog.uniform('brightness'),
        fill: fog.uniform('fill'),
    };
    const array = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let attribute = 0; attribute < ATTRIBUTES; attribute++) {
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribDivisor(attribute, 1);
    }
    gl.bindVertexArray(null);
    const textures = createTextureMemo(gl);
    let groups = [];
    return {
        set(draws) {
            textures.clear();
            const packed = packFog(draws);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, packed.instances, gl.STATIC_DRAW);
            groups = packed.groups.map((group) => ({
                ...group,
                maps: [textures.of(group.maps[0]), textures.of(group.maps[1])],
            }));
        },
        clear() {
            textures.clear();
            groups = [];
        },
        draw(select, time, fill) {
            if (groups.length === 0)
                return;
            addingLight(gl, true);
            select(fog);
            gl.uniform1f(at.time, time);
            gl.uniform1f(at.fill, fill);
            gl.bindVertexArray(array);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            for (const group of groups) {
                for (let attribute = 0; attribute < ATTRIBUTES; attribute++)
                    gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, INSTANCE_BYTES, group.first * INSTANCE_BYTES + attribute * 4 * FLOAT_BYTES);
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, group.maps[0]);
                gl.activeTexture(gl.TEXTURE1);
                gl.bindTexture(gl.TEXTURE_2D, group.maps[1]);
                gl.uniform2fv(at.atlas, group.atlas);
                gl.uniform1f(at.brightness, group.brightness);
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, group.count);
            }
            addingLight(gl, false);
        },
    };
}

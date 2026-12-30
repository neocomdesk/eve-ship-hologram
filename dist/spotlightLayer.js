import { createDepthCopy, createProgram, createTextureMemo } from "./gl.js";
import { spotlightConeShaders, spotlightGlowShaders } from "./shaders.js";
import { packSpotlights, SPOTLIGHT_FLOATS } from "./spotlights.js";
const ATTRIBUTES = SPOTLIGHT_FLOATS / 4;
const BYTES = SPOTLIGHT_FLOATS * 4;
const CONE_VERTICES = 24;
const GLOW_VERTICES = 12;
export function createSpotlightLayer(gl) {
    const cone = createProgram(gl, spotlightConeShaders);
    const glow = createProgram(gl, spotlightGlowShaders);
    const textures = createTextureMemo(gl);
    const copyDepth = createDepthCopy(gl);
    let drawn = [];
    const upload = (set) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, set.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, set.packed, gl.STATIC_DRAW);
    };
    return {
        programs: [cone, glow],
        get count() {
            return drawn.length;
        },
        set(sets) {
            textures.clear();
            for (const { vertexArray, buffer } of drawn) {
                gl.deleteVertexArray(vertexArray);
                gl.deleteBuffer(buffer);
            }
            drawn = sets.map((set) => {
                const vertexArray = gl.createVertexArray();
                const buffer = gl.createBuffer();
                gl.bindVertexArray(vertexArray);
                gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
                for (let attribute = 0; attribute < ATTRIBUTES; attribute++) {
                    gl.enableVertexAttribArray(attribute);
                    gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, BYTES, attribute * 16);
                    gl.vertexAttribDivisor(attribute, 1);
                }
                gl.bindVertexArray(null);
                const shown = {
                    vertexArray,
                    buffer,
                    packed: packSpotlights(set.items, () => 0),
                    items: set.items,
                    cone: textures.of(set.cone),
                    glow: textures.of(set.glow),
                    zOffset: set.zOffset,
                };
                upload(shown);
                return shown;
            });
        },
        follow(slotOfCone) {
            for (const set of drawn) {
                set.packed = packSpotlights(set.items, slotOfCone);
                upload(set);
            }
        },
        draw(select, fill) {
            if (drawn.length === 0)
                return;
            gl.activeTexture(gl.TEXTURE1);
            const { texture: depth } = copyDepth();
            gl.bindTexture(gl.TEXTURE_2D, depth);
            gl.activeTexture(gl.TEXTURE0);
            for (const [program, vertices] of [
                [cone, CONE_VERTICES],
                [glow, GLOW_VERTICES],
            ]) {
                select(program);
                gl.uniform1f(program.uniform('fill'), fill);
                gl.uniform1i(program.uniform('map'), 0);
                if (program === glow) {
                    gl.uniform1i(glow.uniform('sceneDepth'), 1);
                    gl.disable(gl.DEPTH_TEST);
                }
                for (const set of drawn) {
                    gl.uniform1f(program.uniform('zOffset'), set.zOffset);
                    gl.bindTexture(gl.TEXTURE_2D, program === cone ? set.cone : set.glow);
                    gl.bindVertexArray(set.vertexArray);
                    gl.drawArraysInstanced(gl.TRIANGLES, 0, vertices, set.packed.length / SPOTLIGHT_FLOATS);
                }
            }
            gl.enable(gl.DEPTH_TEST);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, null);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindVertexArray(null);
        },
    };
}

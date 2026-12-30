import { addingLight, createDepthCopy, createProgram } from "./gl.js";
import { HAZE_FLOATS, packHaze } from "./haze.js";
import { hazeShaders } from "./hazeShaders.js";
import { BOOSTER_ALWAYS_ON, BOOSTER_WARP } from "./shaders.js";
const ATTRIBUTES = [4, 4, 4, 4, 2];
const BYTES = HAZE_FLOATS * 4;
const BOX_VERTICES = 36;
export function createHazeLayer(gl) {
    const haze = createProgram(gl, hazeShaders);
    const copyDepth = createDepthCopy(gl);
    const buffer = gl.createBuffer();
    const vertexArray = gl.createVertexArray();
    gl.bindVertexArray(vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    ATTRIBUTES.forEach((size, location) => {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, BYTES, location * 16);
        gl.vertexAttribDivisor(location, 1);
    });
    gl.bindVertexArray(null);
    let count = 0;
    return {
        programs: [haze],
        set(items, tints) {
            count = items.length;
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, packHaze(items, tints), gl.STATIC_DRAW);
        },
        draw(select, fill, inWarp) {
            if (count === 0)
                return;
            gl.activeTexture(gl.TEXTURE0);
            const { texture } = copyDepth();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            addingLight(gl, true);
            gl.disable(gl.DEPTH_TEST);
            select(haze);
            gl.uniform1f(haze.uniform('fill'), fill);
            gl.uniform1f(haze.uniform('gain'), BOOSTER_ALWAYS_ON + (BOOSTER_WARP - BOOSTER_ALWAYS_ON) * inWarp);
            gl.bindVertexArray(vertexArray);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, BOX_VERTICES, count);
            gl.bindTexture(gl.TEXTURE_2D, null);
            addingLight(gl, false);
            gl.enable(gl.DEPTH_TEST);
        },
    };
}

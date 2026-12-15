import { addingLight, createProgram, createTextureMemo } from "./gl.js";
import { blinked, packPlanes, PLANE_FLOATS, SCROLL_FLOATS, scrolled } from "./planes.js";
import { planeShaders } from "./shaders.js";
const ATTRIBUTES = PLANE_FLOATS / 4;
const ATTRIBUTE_BYTES = 16;
const BYTES = PLANE_FLOATS * 4;
const SCROLL_BYTES = SCROLL_FLOATS * 4;
export function createPlaneLayer(gl) {
    const planes = createProgram(gl, planeShaders);
    gl.useProgram(planes.program);
    ['layer1', 'layer2', 'mask'].forEach((name, unit) => gl.uniform1i(planes.uniform(name), unit));
    const buffer = gl.createBuffer();
    const scrollBuffer = gl.createBuffer();
    const fadeBuffer = gl.createBuffer();
    const partBuffer = gl.createBuffer();
    const textures = createTextureMemo(gl);
    let rates = new Float32Array(0);
    let offsets = new Float32Array(0);
    let blinks = new Float32Array(0);
    let fades = new Float32Array(0);
    let anyBlink = false;
    let drawn = [];
    return {
        programs: [planes],
        set(sets, tints) {
            textures.clear();
            for (const { vertexArray } of drawn)
                gl.deleteVertexArray(vertexArray);
            const packed = packPlanes(sets, tints);
            const { runs } = packed;
            rates = packed.rates;
            offsets = new Float32Array(rates.length);
            blinks = packed.blinks;
            fades = new Float32Array(blinks.length / 4).fill(1);
            anyBlink = blinks.some((value, i) => i % 4 === 3 && value !== 0);
            gl.bindBuffer(gl.ARRAY_BUFFER, fadeBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, fades, gl.DYNAMIC_DRAW);
            gl.bindBuffer(gl.ARRAY_BUFFER, partBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, packed.parts, gl.STATIC_DRAW);
            gl.bindBuffer(gl.ARRAY_BUFFER, scrollBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, offsets, gl.DYNAMIC_DRAW);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, packed.data, gl.STATIC_DRAW);
            drawn = sets.map((set, i) => {
                const { first, count } = runs[i];
                const vertexArray = gl.createVertexArray();
                gl.bindVertexArray(vertexArray);
                for (let attribute = 0; attribute < ATTRIBUTES; attribute++) {
                    gl.enableVertexAttribArray(attribute);
                    gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, BYTES, first * BYTES + attribute * ATTRIBUTE_BYTES);
                    gl.vertexAttribDivisor(attribute, 1);
                }
                gl.bindBuffer(gl.ARRAY_BUFFER, scrollBuffer);
                gl.enableVertexAttribArray(ATTRIBUTES);
                gl.vertexAttribPointer(ATTRIBUTES, 4, gl.FLOAT, false, SCROLL_BYTES, first * SCROLL_BYTES);
                gl.vertexAttribDivisor(ATTRIBUTES, 1);
                gl.bindBuffer(gl.ARRAY_BUFFER, fadeBuffer);
                gl.enableVertexAttribArray(ATTRIBUTES + 1);
                gl.vertexAttribPointer(ATTRIBUTES + 1, 1, gl.FLOAT, false, 4, first * 4);
                gl.vertexAttribDivisor(ATTRIBUTES + 1, 1);
                gl.bindBuffer(gl.ARRAY_BUFFER, partBuffer);
                gl.enableVertexAttribArray(ATTRIBUTES + 2);
                gl.vertexAttribPointer(ATTRIBUTES + 2, 1, gl.FLOAT, false, 4, first * 4);
                gl.vertexAttribDivisor(ATTRIBUTES + 2, 1);
                gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
                return {
                    vertexArray,
                    count,
                    maps: set.maps.map(textures.of),
                    haze: set.haze,
                    atlas: Math.max(1, set.atlas),
                };
            });
            gl.bindVertexArray(null);
        },
        draw(select, time, fill, steady) {
            if (drawn.length === 0)
                return;
            addingLight(gl, true);
            select(planes);
            gl.bindBuffer(gl.ARRAY_BUFFER, scrollBuffer);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, scrolled(offsets, rates, time));
            if (anyBlink) {
                gl.bindBuffer(gl.ARRAY_BUFFER, fadeBuffer);
                gl.bufferSubData(gl.ARRAY_BUFFER, 0, steady ? fades.fill(1) : blinked(fades, blinks, time));
            }
            gl.uniform1f(planes.uniform('fill'), fill);
            for (const { vertexArray, count, maps, haze, atlas } of drawn) {
                for (let unit = 0; unit < maps.length; unit++) {
                    gl.activeTexture(gl.TEXTURE0 + unit);
                    gl.bindTexture(gl.TEXTURE_2D, maps[unit]);
                }
                gl.uniform1f(planes.uniform('haze'), haze);
                gl.uniform1f(planes.uniform('atlas'), atlas);
                gl.bindVertexArray(vertexArray);
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
            }
            addingLight(gl, false);
        },
    };
}

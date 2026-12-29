import { applyPulse, EFFECT_VERTEX_FLOATS, FLARE_FLOATS, layerOffsets, packEffects, warpWeight, } from "./effects.js";
import { addingLight, createDepthCopy, createProgram, createTextureMemo, } from "./gl.js";
import { effectShaders, flareShaders, PLANE_COVER } from "./shaders.js";
const FLOAT_BYTES = 4;
const VERTEX_BYTES = EFFECT_VERTEX_FLOATS * FLOAT_BYTES;
const FLARE_BYTES = FLARE_FLOATS * FLOAT_BYTES;
const INDEX_BYTES = 4;
const MASK_UNIT = 2;
const DEPTH_UNIT = 3;
const LAYER_UNIFORMS = [
    'fill',
    'alpha',
    'darken',
    'frame',
    'origin',
    'facing',
    'cover',
    'tint',
    'fresnel',
    'transforms',
    'offsets',
    'single',
    'perVertex',
    'part',
    'soft',
];
export function createEffectLayer(gl) {
    const mesh = createProgram(gl, effectShaders);
    const flare = createProgram(gl, flareShaders);
    gl.useProgram(mesh.program);
    ['layer1', 'layer2', 'mask'].forEach((name, unit) => gl.uniform1i(mesh.uniform(name), unit));
    gl.uniform1i(mesh.uniform('sceneDepth'), DEPTH_UNIT);
    const at = Object.fromEntries(LAYER_UNIFORMS.map((name) => [name, mesh.uniform(name)]));
    const flareFill = flare.uniform('fill');
    const clamped = gl.createSampler();
    gl.samplerParameteri(clamped, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(clamped, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(clamped, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const meshArray = gl.createVertexArray();
    const flareArray = gl.createVertexArray();
    const vertexBuffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    const flareBuffer = gl.createBuffer();
    gl.bindVertexArray(meshArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    [3, 3, 2].reduce((offset, size, attribute) => {
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, VERTEX_BYTES, offset * FLOAT_BYTES);
        return offset + size;
    }, 0);
    const flaresFrom = (first) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, flareBuffer);
        for (const attribute of [0, 1, 2, 3, 4])
            gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, FLARE_BYTES, first * FLARE_BYTES + attribute * 16);
    };
    gl.bindVertexArray(flareArray);
    for (const attribute of [0, 1, 2, 3, 4]) {
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribDivisor(attribute, 1);
    }
    flaresFrom(0);
    gl.bindVertexArray(null);
    const textures = createTextureMemo(gl);
    const copyDepth = createDepthCopy(gl);
    let layers = [];
    let flareCount = 0;
    let flareRuns = [0, 0, 0];
    return {
        programs: [mesh, flare],
        set(sets) {
            textures.clear();
            const packed = packEffects(sets);
            gl.bindVertexArray(meshArray);
            gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, packed.vertices, gl.STATIC_DRAW);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, packed.indices, gl.STATIC_DRAW);
            gl.bindVertexArray(null);
            gl.bindBuffer(gl.ARRAY_BUFFER, flareBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, packed.flares, gl.STATIC_DRAW);
            layers = packed.layers.map((layer) => ({
                ...layer,
                maps: [textures.of(layer.maps[0]), textures.of(layer.maps[1]), textures.of(layer.maps[2])],
            }));
            flareCount = packed.flareCount;
            flareRuns = packed.flareRuns;
        },
        draw(select, time, fill, warp = 0, under = false) {
            const chosen = layers.filter(({ solid, alpha }) => (solid || alpha > 0) === under);
            const flaring = under ? 0 : flareCount;
            if (chosen.length === 0 && flaring === 0)
                return;
            addingLight(gl, true);
            if (chosen.length > 0) {
                select(mesh);
                gl.bindVertexArray(meshArray);
                let depth = null;
                for (const layer of chosen) {
                    const weight = warpWeight(layer.warp, warp);
                    if (weight <= 0)
                        continue;
                    if (layer.solid)
                        gl.disable(gl.BLEND);
                    else
                        gl.enable(gl.BLEND);
                    gl.depthMask(layer.solid);
                    if (depth === null && layer.soft.some((value) => value !== 0)) {
                        gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
                        depth = copyDepth().texture;
                        gl.bindTexture(gl.TEXTURE_2D, depth);
                    }
                    gl.uniform4fv(at.soft, layer.soft);
                    gl.uniform1f(at.cover, layer.solid ? 1 : PLANE_COVER);
                    gl.uniform1f(at.fill, fill * weight);
                    for (let unit = 0; unit < layer.maps.length; unit++) {
                        gl.activeTexture(gl.TEXTURE0 + unit);
                        gl.bindTexture(gl.TEXTURE_2D, layer.maps[unit]);
                    }
                    gl.bindSampler(MASK_UNIT, layer.clamp ? clamped : null);
                    if (layer.twoSided)
                        gl.disable(gl.CULL_FACE);
                    else
                        gl.enable(gl.CULL_FACE);
                    gl.frontFace(layer.mirrored ? gl.CW : gl.CCW);
                    applyPulse(layer, time);
                    gl.uniformMatrix3fv(at.frame, false, layer.frameNow);
                    gl.uniform3fv(at.origin, layer.origin);
                    gl.uniform1f(at.facing, layer.facing);
                    gl.uniform3fv(at.tint, layer.color);
                    gl.uniform3fv(at.fresnel, layer.fresnel);
                    gl.uniform4fv(at.transforms, layer.transforms);
                    gl.uniform2fv(at.offsets, layerOffsets(layer, time));
                    gl.uniform1f(at.single, layer.single);
                    gl.uniform1f(at.perVertex, layer.twoSided ? 1 : 0);
                    gl.uniform1i(at.part, layer.part);
                    gl.uniform1f(at.alpha, layer.alpha);
                    const triangles = () => gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
                    if (layer.alpha > 0) {
                        gl.colorMask(true, true, true, false);
                        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
                        gl.uniform1f(at.darken, 1);
                        triangles();
                        gl.colorMask(true, true, true, true);
                        gl.blendFunc(gl.ONE, gl.ONE);
                    }
                    gl.uniform1f(at.darken, 0);
                    triangles();
                }
                gl.enable(gl.BLEND);
                gl.depthMask(false);
                gl.bindSampler(MASK_UNIT, null);
                gl.frontFace(gl.CCW);
                gl.disable(gl.CULL_FACE);
                gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
                gl.bindTexture(gl.TEXTURE_2D, null);
            }
            if (flaring > 0) {
                select(flare);
                gl.bindVertexArray(flareArray);
                let first = 0;
                flareRuns.forEach((count, kind) => {
                    const weight = warpWeight(kind, warp);
                    if (count > 0 && weight > 0) {
                        if (first > 0)
                            flaresFrom(first);
                        gl.uniform1f(flareFill, fill * weight);
                        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
                        if (first > 0)
                            flaresFrom(0);
                    }
                    first += count;
                });
            }
            addingLight(gl, false);
        },
    };
}

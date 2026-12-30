import { DISTORTION_VERTEX_FLOATS, packDistortion, } from "./distortion.js";
import { distortionShaders, warpedShaders } from "./distortionShaders.js";
import { layerOffsets, warpWeight } from "./effects.js";
import { createProgram, createTextureMemo } from "./gl.js";
const FLOAT_BYTES = 4;
const INDEX_BYTES = 4;
const NEUTRAL = 127 / 255;
const UNIFORMS = [
    'frame',
    'origin',
    'facing',
    'part',
    'transforms',
    'offsets',
    'factors',
    'fresnel',
    'reach',
    'taken',
    'axis',
];
export function createDistortionLayer(gl) {
    const bend = createProgram(gl, distortionShaders);
    const warped = createProgram(gl, warpedShaders);
    const at = Object.fromEntries(UNIFORMS.map((name) => [name, bend.uniform(name)]));
    gl.useProgram(bend.program);
    gl.uniform1i(bend.uniform('normalMap'), 0);
    gl.uniform1i(bend.uniform('mask'), 1);
    gl.useProgram(warped.program);
    gl.uniform1i(warped.uniform('scene'), 0);
    gl.uniform1i(warped.uniform('bends'), 1);
    const pixel = warped.uniform('pixel');
    const textures = createTextureMemo(gl);
    let layers = [];
    let array = null;
    let buffers = [];
    let target = null;
    const screen = (filter) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return texture;
    };
    const dropTarget = () => {
        if (target === null)
            return;
        gl.deleteTexture(target.map);
        gl.deleteTexture(target.scene);
        gl.deleteRenderbuffer(target.depth);
        gl.deleteFramebuffer(target.framebuffer);
        target = null;
    };
    const targets = () => {
        const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
        const size = `${width}x${height}`;
        if (target?.size === size)
            return target;
        dropTarget();
        gl.activeTexture(gl.TEXTURE0);
        const map = screen(gl.NEAREST);
        const scene = screen(gl.LINEAR);
        const depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
        const framebuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
        target = { size, map, scene, depth, framebuffer };
        return target;
    };
    return {
        programs: [bend],
        set(sets) {
            textures.clear();
            dropTarget();
            gl.deleteVertexArray(array);
            for (const buffer of buffers)
                gl.deleteBuffer(buffer);
            array = null;
            buffers = [];
            const packed = packDistortion(sets);
            layers = packed.layers.map((layer) => ({
                ...layer,
                maps: [textures.of(layer.maps[0]), textures.of(layer.maps[1])],
            }));
            if (layers.length === 0)
                return;
            array = gl.createVertexArray();
            buffers = [gl.createBuffer(), gl.createBuffer()];
            gl.bindVertexArray(array);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
            gl.bufferData(gl.ARRAY_BUFFER, packed.vertices, gl.STATIC_DRAW);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, packed.indices, gl.STATIC_DRAW);
            [3, 3, 3, 3, 2].reduce((offset, size, attribute) => {
                gl.enableVertexAttribArray(attribute);
                gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, DISTORTION_VERTEX_FLOATS * FLOAT_BYTES, offset * FLOAT_BYTES);
                return offset + size;
            }, 0);
            gl.bindVertexArray(null);
        },
        gather(select, time, strength, warp = 0, siege = 0, flight, more) {
            const chosen = layers.filter((layer) => warpWeight(layer.warp, warp, siege, flight) > 0);
            if ((chosen.length === 0 || strength <= 0) && !more)
                return false;
            const drawing = gl.getParameter(gl.FRAMEBUFFER_BINDING);
            const { framebuffer } = targets();
            const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawing);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, framebuffer);
            gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
            gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
            gl.clearColor(NEUTRAL, NEUTRAL, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.clearColor(0, 0, 0, 0);
            more?.();
            select(bend);
            gl.bindVertexArray(array);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE);
            gl.enable(gl.CULL_FACE);
            gl.depthMask(false);
            for (const layer of strength > 0 ? chosen : []) {
                layer.maps.forEach((map, unit) => {
                    gl.activeTexture(gl.TEXTURE0 + unit);
                    gl.bindTexture(gl.TEXTURE_2D, map);
                });
                const [amount = 0, chromatic = 0, reach = 0, bumpiness = 1] = layer.factors;
                gl.frontFace(layer.mirrored ? gl.CW : gl.CCW);
                gl.uniformMatrix3fv(at.frame, false, layer.frame);
                gl.uniform3fv(at.origin, layer.origin);
                gl.uniform1f(at.facing, layer.facing);
                gl.uniform1i(at.part, layer.part);
                gl.uniform4fv(at.transforms, layer.transforms);
                gl.uniform2fv(at.offsets, layerOffsets({ ...layer, clamp: false }, time));
                const weight = strength * warpWeight(layer.warp, warp, siege, flight);
                gl.uniform3f(at.factors, amount * weight, chromatic, bumpiness);
                gl.uniform3fv(at.axis, layer.axis);
                gl.uniform3fv(at.fresnel, layer.fresnel);
                gl.uniform1f(at.reach, reach);
                for (const taken of [false, true]) {
                    gl.blendEquation(taken ? gl.FUNC_REVERSE_SUBTRACT : gl.FUNC_ADD);
                    gl.colorMask(true, true, !taken, !taken);
                    gl.uniform1f(at.taken, taken ? 1 : 0);
                    gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
                }
            }
            gl.blendEquation(gl.FUNC_ADD);
            gl.colorMask(true, true, true, true);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
            gl.disable(gl.CULL_FACE);
            gl.frontFace(gl.CCW);
            gl.bindVertexArray(null);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, drawing);
            return true;
        },
        apply(cssWidth) {
            const { map, scene } = targets();
            const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
            const perPixel = cssWidth > 0 ? width / cssWidth : 1;
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, map);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, scene);
            gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
            gl.useProgram(warped.program);
            gl.uniform2f(pixel, perPixel / width, perPixel / height);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.bindTexture(gl.TEXTURE_2D, null);
        },
    };
}

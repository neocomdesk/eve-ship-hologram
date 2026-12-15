import { PACKED_FLOATS, SPRITE_FLOATS, boosterSprites, packBoosters, } from "./boosters.js";
import { createProgram, createTexture } from "./gl.js";
import { boosterFlameShaders, boosterSpriteShaders } from "./shaders.js";
const FLOAT_BYTES = 4;
const BOX_VERTICES = 36;
function instanced(gl, floats) {
    const array = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let attribute = 0; attribute < floats / 4; attribute++) {
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, floats * FLOAT_BYTES, attribute * 16);
        gl.vertexAttribDivisor(attribute, 1);
    }
    gl.bindVertexArray(null);
    return { array, buffer };
}
function clamped(gl, image) {
    const texture = createTexture(gl, [image]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
}
export function createBoosterLayer(gl, hull) {
    const sprite = createProgram(gl, boosterSpriteShaders);
    const flame = createProgram(gl, boosterFlameShaders);
    for (const { program, uniform } of [sprite, flame]) {
        gl.useProgram(program);
        gl.uniform3fv(uniform('centre'), Array.from(hull.centre));
        gl.uniform1f(uniform('size'), hull.size);
    }
    gl.useProgram(sprite.program);
    gl.uniform1i(sprite.uniform('sprite'), 0);
    gl.uniform1i(sprite.uniform('depth'), 1);
    gl.useProgram(flame.program);
    gl.uniform1i(flame.uniform('shape'), 0);
    gl.uniform1i(flame.uniform('gradient'), 1);
    const sprites = instanced(gl, SPRITE_FLOATS);
    const boxes = instanced(gl, PACKED_FLOATS);
    const depth = gl.createTexture();
    const depthFramebuffer = gl.createFramebuffer();
    let depthSize = '';
    let shown = null;
    let spriteCount = 0;
    let boxCount = 0;
    const copyDepth = () => {
        const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
        const drawing = gl.getParameter(gl.FRAMEBUFFER_BINDING);
        if (depthSize !== `${width}x${height}`) {
            depthSize = `${width}x${height}`;
            gl.bindTexture(gl.TEXTURE_2D, depth);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.bindFramebuffer(gl.FRAMEBUFFER, depthFramebuffer);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
        }
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawing);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, depthFramebuffer);
        gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, drawing);
        return { width, height };
    };
    let items = [];
    let placedBy = (engine) => Math.max(engine, 0);
    const place = (follow) => {
        placedBy = follow;
        if (shown === null)
            return;
        const placed = boosterSprites(items, shown.look, hull.size);
        for (let at = SPRITE_FLOATS - 1; at < placed.length; at += SPRITE_FLOATS)
            placed[at] = follow(placed[at]);
        spriteCount = placed.length / SPRITE_FLOATS;
        gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, placed, gl.STATIC_DRAW);
        boxCount = items.length;
        gl.bindBuffer(gl.ARRAY_BUFFER, boxes.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, packBoosters(items, follow), gl.STATIC_DRAW);
    };
    const release = () => {
        if (shown)
            for (const texture of [shown.sprite, shown.shape, shown.gradient])
                gl.deleteTexture(texture);
        shown = null;
    };
    return {
        programs: [sprite, flame],
        get shown() {
            return shown !== null;
        },
        set(boosters) {
            release();
            items = boosters?.items ?? [];
            if (boosters === null)
                return;
            shown = {
                ...boosters,
                sprite: createTexture(gl, [boosters.sprite]),
                shape: clamped(gl, boosters.shape),
                gradient: clamped(gl, boosters.gradient),
            };
            const { look } = boosters;
            gl.useProgram(sprite.program);
            gl.uniform4fv(sprite.uniform('glowColor'), [...look.glowColor, ...look.warpGlowColor]);
            gl.uniform4fv(sprite.uniform('haloColor'), [...look.haloColor, ...look.warpHaloColor]);
            gl.uniform4fv(sprite.uniform('glowNoise'), boosters.glowNoise.slice(0, 128));
            gl.useProgram(flame.program);
            gl.uniform4fv(flame.uniform('colors'), [...look.color, ...look.warpColor]);
            gl.uniform2fv(flame.uniform('noise'), [...look.noise, ...look.warpNoise]);
            gl.uniform3fv(flame.uniform('scale'), look.scale);
            gl.uniform2fv(flame.uniform('atlas'), look.atlas);
            gl.uniform3fv(flame.uniform('flameNoise'), boosters.flameNoise.slice(0, 96));
            place(placedBy);
        },
        place,
        draw(select, time, fill, warp) {
            if (shown === null)
                return;
            const { width, height } = copyDepth();
            gl.enable(gl.CULL_FACE);
            select(flame);
            gl.uniform1f(flame.uniform('time'), time);
            gl.uniform1f(flame.uniform('fill'), fill);
            gl.uniform1f(flame.uniform('warp'), warp);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, shown.shape);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, shown.gradient);
            gl.bindVertexArray(boxes.array);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, BOX_VERTICES, boxCount);
            gl.disable(gl.CULL_FACE);
            select(sprite);
            gl.uniform1f(sprite.uniform('time'), time);
            gl.uniform1f(sprite.uniform('fill'), fill);
            gl.uniform1f(sprite.uniform('warp'), warp);
            gl.uniform2f(sprite.uniform('pixel'), 1 / width, 1 / height);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, shown.sprite);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, depth);
            gl.bindVertexArray(sprites.array);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, spriteCount);
            gl.bindVertexArray(null);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, null);
            gl.activeTexture(gl.TEXTURE0);
        },
    };
}

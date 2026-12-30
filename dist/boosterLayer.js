import { PACKED_FLOATS, SPRITE_FLOATS, boosterSprites, packBoosters, } from "./boosters.js";
import { createDepthCopy, createProgram, createTexture, createVolume } from "./gl.js";
import { boosterFlameShaders, boosterSpriteShaders, closeFlameShaders } from "./shaders.js";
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
    const closeFlame = createProgram(gl, closeFlameShaders);
    for (const { program, uniform } of [sprite, flame, closeFlame]) {
        gl.useProgram(program);
        gl.uniform3fv(uniform('centre'), Array.from(hull.centre));
        gl.uniform1f(uniform('size'), hull.size);
    }
    gl.useProgram(sprite.program);
    gl.uniform1i(sprite.uniform('sprite'), 0);
    gl.uniform1i(sprite.uniform('depth'), 1);
    for (const { program, uniform } of [flame, closeFlame]) {
        gl.useProgram(program);
        gl.uniform1i(uniform('shape'), 0);
        gl.uniform1i(uniform('gradient'), 1);
    }
    gl.uniform1i(closeFlame.uniform('closeGradient'), 2);
    gl.uniform1i(closeFlame.uniform('closeNoise'), 3);
    const sprites = instanced(gl, SPRITE_FLOATS);
    const boxes = instanced(gl, PACKED_FLOATS);
    const copyDepth = createDepthCopy(gl);
    let shown = null;
    let spriteCount = 0;
    let boxCount = 0;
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
        gl.bufferData(gl.ARRAY_BUFFER, packBoosters(items, follow, shown.close?.cells), gl.STATIC_DRAW);
    };
    const release = () => {
        if (shown)
            for (const texture of [
                shown.sprite,
                shown.shape,
                shown.gradient,
                shown.close?.gradient,
                shown.close?.noise,
            ])
                gl.deleteTexture(texture ?? null);
        shown = null;
    };
    return {
        programs: [sprite, flame, closeFlame],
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
                close: boosters.close && {
                    ...boosters.close,
                    gradient: clamped(gl, boosters.close.gradient),
                    noise: createVolume(gl, boosters.close.noise),
                },
            };
            const { look, close } = boosters;
            gl.useProgram(sprite.program);
            gl.uniform4fv(sprite.uniform('glowColor'), [...look.glowColor, ...look.warpGlowColor]);
            gl.uniform4fv(sprite.uniform('haloColor'), [...look.haloColor, ...look.warpHaloColor]);
            gl.uniform4fv(sprite.uniform('glowNoise'), boosters.glowNoise.slice(0, 128));
            const { program, uniform } = close ? closeFlame : flame;
            gl.useProgram(program);
            gl.uniform3fv(uniform('scale'), look.scale);
            gl.uniform2fv(uniform('atlas'), look.atlas);
            if (close) {
                const { frequencies, shapes } = close.look;
                gl.uniform3fv(uniform('frequencies'), frequencies);
                gl.uniform4fv(uniform('colors'), shapes.flatMap(({ colors }) => colors));
                gl.uniform2fv(uniform('speeds'), shapes.flatMap(({ speeds }) => speeds));
                gl.uniform3fv(uniform('starts'), shapes.flatMap(({ starts }) => starts));
                gl.uniform3fv(uniform('ends'), shapes.flatMap(({ ends }) => ends));
            }
            else {
                gl.uniform4fv(uniform('colors'), [...look.color, ...look.warpColor]);
                gl.uniform2fv(uniform('noise'), [...look.noise, ...look.warpNoise]);
                gl.uniform3fv(uniform('flameNoise'), boosters.flameNoise.slice(0, 96));
            }
            place(placedBy);
        },
        place,
        draw(select, time, fill, warp, throttle) {
            if (shown === null)
                return;
            const { texture: depth, width, height } = copyDepth();
            gl.enable(gl.CULL_FACE);
            const drawn = shown.close ? closeFlame : flame;
            select(drawn);
            gl.uniform1f(drawn.uniform('time'), time);
            gl.uniform1f(drawn.uniform('fill'), fill);
            gl.uniform1f(drawn.uniform('warp'), warp);
            gl.uniform1f(drawn.uniform('throttle'), throttle);
            if (shown.close) {
                gl.activeTexture(gl.TEXTURE2);
                gl.bindTexture(gl.TEXTURE_2D, shown.close.gradient);
                gl.activeTexture(gl.TEXTURE3);
                gl.bindTexture(gl.TEXTURE_3D, shown.close.noise);
            }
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
            gl.uniform1f(sprite.uniform('throttle'), throttle);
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

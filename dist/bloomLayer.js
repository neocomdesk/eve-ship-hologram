import { bloomLevels } from "./bloom.js";
import { createPlainTexture, createProgram } from "./gl.js";
import { bloomBlurShaders, bloomDownShaders } from "./shaders.js";
export function createBloomLayer(gl) {
    const down = createProgram(gl, bloomDownShaders);
    const blur = createProgram(gl, bloomBlurShaders);
    gl.useProgram(blur.program);
    gl.uniform1i(blur.uniform('below'), 1);
    const black = createPlainTexture(gl, [0, 0, 0, 255]);
    const target = (width, height) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, width, height);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const framebuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        return { texture, framebuffer };
    };
    let size = '';
    let levels = [];
    const resize = (width, height) => {
        for (const { down, across } of levels)
            for (const { texture, framebuffer } of [down, across]) {
                gl.deleteTexture(texture);
                gl.deleteFramebuffer(framebuffer);
            }
        levels = bloomLevels(width, height).map((level) => ({
            ...level,
            down: target(level.width, level.height),
            across: target(level.width, level.height),
        }));
        size = `${width}x${height}`;
    };
    const pass = (from, into, { width, height }) => {
        gl.bindTexture(gl.TEXTURE_2D, from);
        gl.bindFramebuffer(gl.FRAMEBUFFER, into.framebuffer);
        gl.viewport(0, 0, width, height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const blurred = (taps, level) => {
        gl.uniform4fv(blur.uniform('taps'), taps);
        gl.uniform1i(blur.uniform('count'), taps.length / 4);
        gl.uniform2f(blur.uniform('target'), 1 / level.width, 1 / level.height);
    };
    return {
        draw(source, width, height) {
            if (size !== `${width}x${height}`)
                resize(width, height);
            gl.activeTexture(gl.TEXTURE0);
            gl.useProgram(down.program);
            let from = source;
            let texel = [1 / width, 1 / height];
            levels.forEach((level, i) => {
                gl.uniform1i(down.uniform('weighted'), i === 0 ? 1 : 0);
                gl.uniform2f(down.uniform('texel'), texel[0], texel[1]);
                gl.uniform2f(down.uniform('target'), 1 / level.width, 1 / level.height);
                pass(from, level.down, level);
                from = level.down.texture;
                texel = [1 / level.width, 1 / level.height];
            });
            gl.useProgram(blur.program);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, black);
            gl.activeTexture(gl.TEXTURE0);
            gl.uniform1f(blur.uniform('tint'), 1);
            gl.uniform2f(blur.uniform('direction'), 1, 0);
            for (const level of levels) {
                blurred(level.horizontal, level);
                pass(level.down.texture, level.across, level);
            }
            gl.uniform2f(blur.uniform('direction'), 0, 1);
            let below = black;
            for (let i = levels.length - 1; i >= 0; i--) {
                const level = levels[i];
                gl.activeTexture(gl.TEXTURE1);
                gl.bindTexture(gl.TEXTURE_2D, below);
                gl.activeTexture(gl.TEXTURE0);
                gl.uniform1f(blur.uniform('tint'), level.tint);
                blurred(level.vertical, level);
                pass(level.across.texture, level.down, level);
                below = level.down.texture;
            }
            return below;
        },
    };
}

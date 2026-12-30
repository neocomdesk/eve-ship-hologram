import { createProgram } from "./gl.js";
import { LINE_FLOATS } from "./lines.js";
import { common } from "./shaders.js";
const DESIGN_HEIGHT = 1080;
const TAU = 6.283185307179586;
export const lineShaders = [
    `${common}
layout(location = 0) in vec3 across;
layout(location = 1) in vec3 along;
layout(location = 2) in vec3 origin;
layout(location = 3) in vec2 shape;
layout(location = 4) in vec4 light;
uniform vec2 pixel;
out vec4 tint;
out float side;

vec4 around(float step) {
  float angle = (step + 0.5) / shape.x * ${TAU};
  return project(origin + across * cos(angle) + along * sin(angle));
}

void main() {
  float step = min(float(gl_VertexID >> 1), shape.x);
  side = float(gl_VertexID & 1);
  vec4 here = around(step);
  vec4 before = around(step - 1.0);
  vec4 after = around(step + 1.0);
  vec2 run = (after.xy / after.w - before.xy / before.w) / pixel;
  vec2 out_ = vec2(-run.y, run.x) / max(length(run), 1e-6);
  tint = light;
  gl_Position = here;
  gl_Position.xy += out_ * (side - 0.5) * shape.y * pixel * here.w;
}`,
    `${common}
uniform sampler2D map;
uniform float fill;
uniform float cover;
uniform float darken;
in vec4 tint;
in float side;
out vec4 colour;

void main() {
  vec4 texel = texture(map, vec2(side, 0.5));
  if (darken > 0.0) {
    colour = vec4(0.0, 0.0, 0.0, texel.a * tint.a * fill);
    return;
  }
  colour = vec4(texel.rgb * tint.rgb * mix(1.0, texel.a, tint.a) * fill, cover);
}`,
];
const UNIFORMS = ['map', 'pixel', 'fill', 'cover', 'darken'];
const SIZES = [3, 3, 3, 2, 4];
const SEGMENTS_AT = 9;
const FLAT_AT = 14;
export function createLines(gl, mapUnit) {
    const program = createProgram(gl, lineShaders);
    const on = Object.fromEntries(UNIFORMS.map((name) => [name, program.uniform(name)]));
    let loaded = [];
    const release = () => {
        for (const { array, buffer } of loaded) {
            gl.deleteVertexArray(array);
            gl.deleteBuffer(buffer);
        }
        loaded = [];
    };
    const upload = ({ rows, map, warp }, textureOf) => {
        const texture = textureOf(map);
        const array = gl.createVertexArray();
        const buffer = gl.createBuffer();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(rows.flat()), gl.STATIC_DRAW);
        SIZES.reduce((offset, size, location) => {
            gl.enableVertexAttribArray(location);
            gl.vertexAttribPointer(location, size, gl.FLOAT, false, LINE_FLOATS * 4, offset * 4);
            gl.vertexAttribDivisor(location, 1);
            return offset + size;
        }, 0);
        gl.bindVertexArray(null);
        return {
            array,
            buffer,
            map: texture,
            count: rows.length,
            vertices: 2 * (Math.max(...rows.map((row) => row[SEGMENTS_AT])) + 1),
            covers: rows.some((row) => row[FLAT_AT] > 0),
            warp,
        };
    };
    return {
        program,
        get sets() {
            return loaded.length;
        },
        set(sets, textureOf) {
            release();
            loaded = sets.map((set) => upload(set, textureOf));
        },
        draw(fillOf, cover) {
            const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
            const thin = 2 * Math.min(1, height / DESIGN_HEIGHT);
            gl.uniform1i(on.map, mapUnit);
            gl.uniform2f(on.pixel, thin / width, thin / height);
            gl.uniform1f(on.cover, cover);
            gl.enable(gl.BLEND);
            gl.depthMask(false);
            gl.disable(gl.CULL_FACE);
            gl.activeTexture(gl.TEXTURE0 + mapUnit);
            for (const { array, map, count, vertices, covers, warp } of loaded) {
                const fill = fillOf(warp);
                if (fill <= 0)
                    continue;
                const ribbons = (darken) => {
                    gl.uniform1f(on.darken, darken);
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, vertices, count);
                };
                gl.uniform1f(on.fill, fill);
                gl.bindVertexArray(array);
                gl.bindTexture(gl.TEXTURE_2D, map);
                if (covers) {
                    gl.colorMask(true, true, true, false);
                    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
                    ribbons(1);
                    gl.colorMask(true, true, true, true);
                    gl.blendFunc(gl.ONE, gl.ONE);
                }
                ribbons(0);
            }
        },
        release,
    };
}

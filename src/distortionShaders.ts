import type { Shaders } from './gl.ts';
import { common, fullScreen, layerPlacing, ridden } from './shaders.ts';

export const distortionShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 tangent;
layout(location = 3) in vec3 binormal;
layout(location = 4) in vec2 uv;
uniform mat3 frame;
uniform vec3 origin;
uniform float facing;
uniform vec4 transforms[2];
uniform vec2 offsets[2];
uniform float reach;
uniform int part;
uniform vec3 axis;
${ridden}
out vec4 mapAt;
out vec3 outward;
out vec3 across;
out vec3 along;
out vec3 toEye;
out float far;

void main() {
${layerPlacing}
  vec3 point = axes * (spin * position) + middle;
  outward = normalize(axes * (spin * normal));
  across = normalize(axes * (spin * tangent));
  along = normalize(axes * (spin * binormal));
  toEye = normalize(eye - point);
  vec3 sums = abs((axes[0] + axes[1] + axes[2]) * reach);
  float widest = max(sums.x, max(sums.y, sums.z));
  far = widest > 0.0 ? max(1.0, length(eye - point) * size / widest) : 1.0;
  mapAt = vec4(
    uv * transforms[0].zw + transforms[0].xy + offsets[0],
    uv * transforms[1].zw + transforms[1].xy + offsets[1]
  );
  gl_Position = project(point);
}`,
  `${common}
in vec4 mapAt;
in vec3 outward;
in vec3 across;
in vec3 along;
in vec3 toEye;
in float far;
uniform sampler2D normalMap;
uniform sampler2D mask;
uniform vec3 factors;
uniform vec3 fresnel;
uniform float taken;
out vec4 colour;

const float MOST = 64.0;

void main() {
  vec3 bump = texture(normalMap, mapAt.xy).xyz * 2.0 - 1.0;
  bump.z /= factors.z;
  bump = normalize(bump);
  vec3 seen = view * (bump.x * across + bump.y * along + bump.z * outward);
  float rim = pow(max(1.0 - clamp(dot(toEye, outward) - fresnel.z, 0.0, 1.0), 1e-7), fresnel.x);
  float edge = fresnel.y < 0.0 ? (1.0 - min(rim, 1.0)) * -fresnel.y : rim * fresnel.y;
  vec2 bent = seen.xy * texture(mask, mapAt.zw).r * edge * factors.x * lens / far / MOST;
  colour = taken > 0.0
    ? vec4(bent.x, -bent.y, 0.0, 0.0)
    : vec4(-bent.x, bent.y, 1.0 / 256.0, factors.y);
}`,
];

export const warpedShaders: Shaders = [
  fullScreen,
  `${common}
uniform sampler2D scene;
uniform sampler2D bends;
uniform vec2 pixel;
out vec4 colour;

const float MOST = 64.0;

void main() {
  vec2 here = gl_FragCoord.xy / vec2(textureSize(scene, 0));
  vec4 bend = texture(bends, here);
  if (bend.b == 0.0) discard;
  vec2 shift = (bend.rg - 0.5) * 2.0 * MOST * pixel;
  shift.y = -shift.y;
  if (texture(bends, here + shift).b < 1.0 / 256.0) discard;
  float kept = 1.0 - bend.a / (bend.b * 256.0);
  vec4 red = texture(scene, here + shift);
  vec4 green = texture(scene, here + shift * (0.5 + 0.5 * kept));
  vec4 blue = texture(scene, here + shift * kept);
  colour = vec4(red.r, green.g, blue.b, max(red.a, max(green.a, blue.a)));
}`,
];

import { common, ridden } from './shaders.ts';

export const bannerShaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
layout(location = 3) in float ride;
${ridden}
out vec3 point;
out vec3 facing;
out vec2 at;
void main() {
  int part = int(ride);
  point = riding(position, part);
  facing = part > 0 ? turnedBy(normal, part) : normal;
  at = uv;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 facing;
in vec2 at;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D mask;
uniform sampler2D image;
uniform vec4 layer1Transform;
uniform vec4 layer2Transform;
uniform vec4 scrolled;
uniform vec3 tint;
uniform float cover;
uniform float fill;
out vec4 colour;

void main() {
  float toward = dot(normalize(eye - point), normalize(facing));
  bool outer = toward >= 0.0;
  vec2 one = at * layer1Transform.xy + layer1Transform.zw;
  vec2 two = at * layer2Transform.xy + layer2Transform.zw;
  vec2 read = at;
  if (!outer) {
    one.x = 1.0 - one.x;
    two.x = 1.0 - two.x;
    read.x = 1.0 - read.x;
  }
  vec4 first = texture(layer1, one + scrolled.xy);
  vec4 second = texture(layer2, two + scrolled.zw);
  vec4 logo = texture(image, read);
  float rim = 1.0 - min(abs(toward), 1.0);
  vec3 light = first.rgb * second.rgb * texture(mask, read).rgb * logo.rgb * (rim * rim + 1.0) * tint;
  colour = vec4(light * first.a * second.a * logo.a * fill, cover);
}`,
] as const;

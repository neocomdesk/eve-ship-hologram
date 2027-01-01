export declare const bannerShaders: readonly [`#version 300 es
precision highp float;
precision highp int;

uniform vec3 eye;
uniform mat3 view;
uniform vec2 screenShape;
uniform float lens;

const float FOCAL = 1.762;
const float SHARPER = -1.0;
const float SHOULDER = 4.5;
const float SHOULDER_STRAIGHT = 0.2;

vec3 shoulder(vec3 light) {
  vec3 curved = pow(1.0 - exp(-pow(light, vec3(SHOULDER))), vec3(1.0 / SHOULDER));
  return mix(curved, light, lessThan(light, vec3(SHOULDER_STRAIGHT)));
}

vec3 unshoulder(vec3 colour) {
  vec3 curved = pow(-log(1.0 - pow(min(colour, vec3(0.999)), vec3(SHOULDER))), vec3(1.0 / SHOULDER));
  return mix(curved, colour, lessThan(colour, vec3(SHOULDER_STRAIGHT)));
}

vec4 picking(int i) {
  return vec4(equal(ivec4(i), ivec4(0, 1, 2, 3)));
}

vec4 project(vec3 point) {
  vec3 seen = view * (point - eye);
  return vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
}

layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
layout(location = 3) in float ride;
${string}
out vec3 point;
out vec3 facing;
out vec2 at;
void main() {
  int part = int(ride);
  point = riding(position, part);
  facing = part > 0 ? turnedBy(normal, part) : normal;
  at = uv;
  gl_Position = project(point);
}`, "#version 300 es\nprecision highp float;\nprecision highp int;\n\nuniform vec3 eye;\nuniform mat3 view;\nuniform vec2 screenShape;\nuniform float lens;\n\nconst float FOCAL = 1.762;\nconst float SHARPER = -1.0;\nconst float SHOULDER = 4.5;\nconst float SHOULDER_STRAIGHT = 0.2;\n\nvec3 shoulder(vec3 light) {\n  vec3 curved = pow(1.0 - exp(-pow(light, vec3(SHOULDER))), vec3(1.0 / SHOULDER));\n  return mix(curved, light, lessThan(light, vec3(SHOULDER_STRAIGHT)));\n}\n\nvec3 unshoulder(vec3 colour) {\n  vec3 curved = pow(-log(1.0 - pow(min(colour, vec3(0.999)), vec3(SHOULDER))), vec3(1.0 / SHOULDER));\n  return mix(curved, colour, lessThan(colour, vec3(SHOULDER_STRAIGHT)));\n}\n\nvec4 picking(int i) {\n  return vec4(equal(ivec4(i), ivec4(0, 1, 2, 3)));\n}\n\nvec4 project(vec3 point) {\n  vec3 seen = view * (point - eye);\n  return vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);\n}\n\nin vec3 point;\nin vec3 facing;\nin vec2 at;\nuniform sampler2D layer1;\nuniform sampler2D layer2;\nuniform sampler2D mask;\nuniform sampler2D image;\nuniform vec4 layer1Transform;\nuniform vec4 layer2Transform;\nuniform vec4 scrolled;\nuniform vec3 tint;\nuniform float cover;\nuniform float fill;\nout vec4 colour;\n\nvoid main() {\n  float toward = dot(normalize(eye - point), normalize(facing));\n  bool outer = toward >= 0.0;\n  vec2 one = at * layer1Transform.xy + layer1Transform.zw;\n  vec2 two = at * layer2Transform.xy + layer2Transform.zw;\n  vec2 read = at;\n  if (!outer) {\n    one.x = 1.0 - one.x;\n    two.x = 1.0 - two.x;\n    read.x = 1.0 - read.x;\n  }\n  vec4 first = texture(layer1, one + scrolled.xy);\n  vec4 second = texture(layer2, two + scrolled.zw);\n  vec4 logo = texture(image, read);\n  float rim = 1.0 - min(abs(toward), 1.0);\n  vec3 light = first.rgb * second.rgb * texture(mask, read).rgb * logo.rgb * (rim * rim + 1.0) * tint;\n  colour = vec4(light * first.a * second.a * logo.a * fill, cover);\n}"];

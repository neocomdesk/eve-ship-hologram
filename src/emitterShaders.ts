import { common, particleOut, storedLight } from './shaders.ts';

const BIRTH = `
layout(location = 0) in vec4 bornAt;
layout(location = 1) in vec4 bornAcross;
layout(location = 2) in vec4 bornAhead;
layout(location = 3) in vec4 bornDrift;
uniform float inherit;
`;

const SLOTTED = `
  float slot = float(gl_InstanceID);
  float since = time - slot / rate;
  float period = slots / rate;
  float cycle = floor(since / period);
  float age = since - cycle * period;
  uint state = hash(uint(seed) * 7919u + uint(gl_InstanceID)) ^ hash(uint(int(cycle) + 1048576));`;

const THROWN = `
  float age = time - bornAt.w;
  uint state = hash(uint(bornAcross.w * 16777215.0) + uint(seed) * 7919u);
  mat3 turned = mat3(bornAcross.xyz, cross(bornAhead.xyz, bornAcross.xyz), bornAhead.xyz);`;

const PULL = `vec4(turned * attractor.xyz + bornAt.xyz, attractor.w)`;

const emitterVertex = (born: boolean) => `${common}
precision highp sampler3D;

${born ? BIRTH : ''}
uniform float time;
uniform int kind;
uniform bool fluid;
uniform int maxSteps;
uniform vec3 centre;
uniform float size;
uniform float seed;
uniform float rate;
uniform float slots;
uniform vec2 life;
uniform float burst[10];
uniform vec3 at;
uniform vec2 speed;
uniform float drag;
uniform float stretch;
uniform vec4 attractor;
uniform vec3 push;
uniform vec4 colours[4];

uniform vec3 direction;
uniform vec2 cone;
uniform float ball;
uniform vec4 sizes;
uniform float exponent;
uniform float tile;
uniform float gravity;
uniform vec2 turbulence;
uniform sampler3D noise;

uniform mat3 basis;
uniform vec3 spawn;
uniform mat3 aim;
uniform vec2 radii;
uniform vec2 phi;
uniform vec2 theta;
uniform vec4 bounds;
uniform vec2 turn;
uniform vec2 spin;
uniform vec2 cell;
uniform vec2 mass;
uniform float midpoint;
uniform vec4 factors;
uniform float ramp;
uniform vec4 distanceScale;

out vec2 at0;
out vec2 cellAt;
out vec4 tint;
out float near;
${born ? 'out vec2 depthAt;' : ''}

const int MAX_STEPS = 32;
const float STEP = 1.0 / 60.0;
const float TURBULENCE_LENGTH = 4096.0;
const float TURBULENCE_SPEED = 0.05;
const float PI = 3.14159265;
const float SOFT_SHARE = 0.333;

uint hash(uint x) {
  x ^= x >> 16;
  x *= 0x7feb352du;
  x ^= x >> 15;
  x *= 0x846ca68bu;
  return x ^ (x >> 16);
}

float draw(inout uint state) {
  state = hash(state);
  return float(state >> 8) / 16777215.0;
}

float burstAt(float spawned) {
  float period = burst[0];
  if (period <= 0.0) return 1.0;
  float into = (mod(spawned, period) - (period - burst[1])) / burst[1];
  if (into < 0.0) return 0.0;
  float k = clamp(into, 0.0, 1.0) * 7.0;
  int i = min(int(k), 6);
  return mix(burst[2 + i], burst[3 + i], k - float(i));
}

vec3 turbulenceAt(vec3 position, float clock) {
  vec3 point = position * turbulence.y / TURBULENCE_LENGTH;
  point += textureLod(noise, vec3(0.0, 0.0, clock * TURBULENCE_SPEED / 32.0), 0.0).xyz;
  vec3 sum = vec3(0.0);
  float amplitude = 1.0;
  for (int octave = 0; octave < 3; octave++) {
    sum += (textureLod(noise, point, 0.0).xyz - 0.5) * amplitude;
    amplitude *= 0.5;
    point = 2.0 * point.zyx;
  }
  return sum;
}

void travel(inout vec3 position, inout vec3 velocity, float age, float weight, vec4 pull) {
  bool turbulent = turbulence.x != 0.0;
  bool pulled = pull.w != 0.0;
  if (!turbulent && !pulled && push == vec3(0.0) && gravity == 0.0 && drag >= 0.0) {
    float held = drag / weight;
    if (held > 0.0) {
      float left = exp(-held * age);
      position += velocity * (1.0 - left) / held;
      velocity *= left;
    } else {
      position += velocity * age;
    }
    return;
  }
  bool quadratic = fluid || kind == 0 && drag < 0.0;
  if (!turbulent && !pulled && push == vec3(0.0) && gravity == 0.0 && quadratic) {
    float speed_ = length(velocity);
    if (speed_ > 0.0) {
      float held = -drag * speed_ * age;
      position += velocity / speed_ * log(1.0 + held) / -drag;
      velocity /= 1.0 + held;
    }
    return;
  }
  int steps = int(clamp(ceil(age / STEP), 1.0, float(maxSteps)));
  float dt = age / float(steps);
  float born = time - age;
  for (int step = 0; step < MAX_STEPS; step++) {
    if (step >= steps) break;
    velocity.y += gravity * dt;
    velocity += push / weight * dt;
    if (turbulent) velocity += turbulenceAt(position, born + dt * float(step)) * turbulence.x * dt;
    if (pulled) {
      vec3 toward = pull.xyz - position;
      float reach = length(toward);
      if (reach > 0.0) velocity += toward / reach * pull.w / weight * dt;
    }
    if (quadratic) velocity /= 1.0 - length(velocity) * drag * dt;
    else velocity *= exp(-drag / weight * dt);
    position += velocity * dt;
  }
}

vec4 graded(float age) {
  if (age <= 0.333) return mix(colours[0], colours[1], age / 0.333);
  if (age <= 0.666) return mix(colours[1], colours[2], age / 0.333 - 1.0);
  return mix(colours[2], colours[3], age / (1.0 - 0.666) - 0.666 / (1.0 - 0.666));
}

void hide() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
${born ? THROWN : SLOTTED}
  uint own = hash(state) >> 16;
  float ownShare = float(own) / 65535.0;
  float lifetime = mix(life.x, life.y, ${born ? 'bornAhead.w' : 'kind == 0 ? ownShare : draw(state)'});
  float lived = age / lifetime;
  if (${born ? 'age < 0.0 || lived >= 1.0' : 'lived >= 1.0 || draw(state) >= burstAt(time - age)'}) {
    hide();
    return;
  }
  vec3 position;
  vec3 velocity;
  float weight = 1.0;
  if (kind == 0) {
    float open = mix(cone.x, cone.y, draw(state));
    float around = draw(state) * 4.0 * PI;
    vec3 along = normalize(direction);
    vec3 side = abs(along.x) > abs(along.y) ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 up = normalize(cross(along, side));
    side = cross(along, up);
    vec3 heading =
      along * cos(open) + side * sin(open) * sin(around) + up * sin(open) * cos(around);
    position = at + heading * ball;
    velocity = heading * mix(speed.x, speed.y, draw(state));
  } else {
    float tilt = mix(phi.x, phi.y, draw(state));
    float round_ = mix(theta.x, theta.y, draw(state));
    vec3 heading = aim * vec3(sin(tilt) * cos(round_), -cos(tilt), sin(tilt) * sin(round_));
    position = spawn + heading * mix(radii.x, radii.y, draw(state));
    velocity = heading * mix(speed.x, speed.y, draw(state));
    weight = max(mix(mass.x, mass.y, draw(state)), 1e-6);
  }
  vec4 pull = attractor;
  ${born ? `if (kind == 0) {
    position = turned * position + bornAt.xyz;
    velocity = turned * velocity + bornDrift.xyz * inherit;
    pull = ${PULL};
  }` : ''}
  travel(position, velocity, age, weight, pull);
  if (kind != 0) {
    position = basis * position + at;
    velocity = basis * velocity;
    ${born ? `position = turned * position + bornAt.xyz + bornDrift.xyz * age;
    velocity = turned * velocity + bornDrift.xyz;` : ''}
  }
  vec3 seen = view * ((position - centre) / size - eye) * size;
  vec3 moving = view * velocity;
  near = 1.0;
  vec2 offset;
  if (kind == 0) {
    float left = 1.0 - lived;
    float spline = sizes.x * left * left + sizes.y * 2.0 * lived * left + sizes.z * lived * lived;
    float across = spline * (1.0 + sizes.w * ownShare);
    vec2 reach = corner * across * 0.25;
    float fade = 1.0;
    if (stretch < 0.0) {
      vec3 before = view * ((position + velocity * stretch - centre) / size - eye) * size;
      vec2 gone = seen.xy - before.xy;
      float run = length(gone);
      vec2 ahead = run > 0.0 ? gone / run : vec2(1.0, 0.0);
      offset = vec2(reach.x * ahead.x - reach.y * ahead.y, reach.y * ahead.x + reach.x * ahead.y);
      if (corner.x < 0.0) offset -= gone;
      fade = 0.5 * across / max(0.5 * across + run, 1e-6);
    } else {
      float sense = fract(float(own) * 0.000153) > 0.5 ? 1.0 : -1.0;
      float angle = stretch * age * sense + float(own) * 0.000096;
      offset = vec2(
        reach.x * cos(angle) + reach.y * sin(angle),
        reach.x * sin(angle) - reach.y * cos(angle));
    }
    tint = graded(pow(lived, log(exponent) / log(0.5)));
    tint.rgb *= tint.a;
    tint *= fade;
    at0 = vec2((tile + corner.x * 0.5 + 0.5), corner.y * 0.5 + 0.5);
    cellAt = vec2(0.0);
    seen.xy += offset;
    ${born ? 'depthAt = vec2(0.0);' : ''}
  } else {
    float across = mix(mix(bounds.x, bounds.y, draw(state)), mix(bounds.z, bounds.w, draw(state)), lived);
    if (kind == 1) {
      float far = clamp((seen.z - distanceScale.x) / (distanceScale.y - distanceScale.x), 0.0, 1.0);
      across *= mix(distanceScale.z, distanceScale.w, far);
      near = clamp(seen.z / 100.0, 0.0, 1.0);
    }
    float angle = mix(turn.x, turn.y, draw(state)) + mix(spin.x, spin.y, draw(state)) * age + factors.y;
    offset = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * (corner * 0.5 * across);
    vec2 screen = moving.xy * screenShape;
    float run = length(screen);
    seen.xy += offset;
    if (run > 0.0)
      seen += moving * stretch * clamp(lived / max(ramp, 1e-6), 0.0, 1.0) * dot(offset, screen / run);
    ${born ? 'depthAt = vec2(seen.z, across * SOFT_SHARE) / size;' : ''}
    float early = clamp(lived / midpoint, 0.0, 1.0);
    float late = clamp((lived - midpoint) / (1.0 - midpoint), 0.0, 1.0);
    tint = lived > midpoint ? mix(colours[1], colours[2], late) : mix(colours[0], colours[1], early);
    tint *= colours[3];
    at0 = vec2(corner.x * 0.5 + 0.5, 0.5 - corner.y * 0.5);
    float index = floor(mix(cell.x, cell.y, draw(state))) / factors.w;
    cellAt = vec2(fract(index), floor(index) / factors.w);
  }
  seen /= size;
  gl_Position = vec4(seen.xy * FOCAL * screenShape, seen.z - 0.1, seen.z);
}`;

const SOFT = `
in vec2 depthAt;
uniform highp sampler2D sceneDepth;

float clearOf() {
  float here = texelFetch(sceneDepth, ivec2(gl_FragCoord.xy), 0).x * 2.0 - 1.0;
  float behind = 0.1 / max(1.0 - here, 1e-7);
  return clamp((behind - depthAt.x) / max(depthAt.y, 1e-7), 0.0, 1.0);
}
`;

const emitterFragment = (born: boolean) => `${common}
in vec2 at0;
in vec2 cellAt;
in vec4 tint;
in float near;
uniform int kind;
uniform float time;
uniform vec4 factors;
uniform vec4 layers[3];
uniform sampler2D map0;
uniform sampler2D map1;
uniform sampler2D map2;
${particleOut}
${storedLight}
${born ? SOFT : ''}

void main() {
  if (kind == 0) {
    vec2 tiles = vec2(textureSize(map0, 0));
    vec4 texel = texture(map0, vec2(at0.x * tiles.y / tiles.x, at0.y));
    vec4 lit = vec4(decoded(texel.rgb), texel.a) * tint;
    shine(max(lit.rgb, 0.0), lit.a);
    return;
  }
  vec4 texel = kind == 1
    ? texture(map0, fract(layers[0].xy * at0 + layers[0].zw) / factors.w + cellAt)
    : texture(map0, layers[0].xy * at0 + layers[0].zw + time * layers[2].xy)
      * texture(map1, layers[1].xy * at0 + layers[1].zw + time * layers[2].zw)
      * texture(map2, at0);
  float opacity = texel.a * tint.a;
  float kept = mix(1.0, opacity, factors.x);
  float shown = near${born ? ' * clearOf()' : ''};
  shine(texel.rgb * tint.rgb * kept * shown, opacity * factors.z * shown);
}`;

export const emitterShaders = [emitterVertex(false), emitterFragment(false)] as const;
export const sparkShaders = [emitterVertex(true), emitterFragment(true)] as const;

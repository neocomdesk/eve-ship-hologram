import { createPlainTexture, createTexture, type Program } from './gl.ts';
import type { GunRig } from './gunRig.ts';
import { MAX_TURRET_BONES, stillPose } from './pose.ts';
import type { WarpKind } from './stances.ts';
import type { LoadedTurret, PlacedTurrets } from './turretLoad.ts';
import { INSTANCE_FLOATS, turretPoser, type TurretPoser } from './turrets.ts';

const STRIDE = INSTANCE_FLOATS * 4;
const FLAT_NORMAL = [128, 128, 255, 255];
const PLAIN_SURFACE = [200, 0, 0, 0];
const STILL = stillPose(MAX_TURRET_BONES);
const TURN_LENGTH = (MAX_TURRET_BONES + 1) * 4;
const SHIFT_LENGTH = (MAX_TURRET_BONES + 1) * 3;

interface Model {
  vertices: WebGLBuffer;
  indices: WebGLBuffer;
  count: number;
  maps: [WebGLTexture, WebGLTexture, WebGLTexture];
  clip: number;
  poser: TurretPoser | null;
  bones: WebGLBuffer | null;
  gunBones: WebGLBuffer | null;
}

interface Draw {
  turret: LoadedTurret;
  model: Model;
  buffer: WebGLBuffer;
  first: number;
  vertexArray: WebGLVertexArrayObject;
  guns: WebGLVertexArrayObject[];
  instances: number;
  mirrored: boolean;
}

interface Uniforms {
  mounted: WebGLUniformLocation | null;
  clip: WebGLUniformLocation | null;
  decals: WebGLUniformLocation | null;
}

interface PoseUniforms {
  turns: WebGLUniformLocation | null;
  shifts: WebGLUniformLocation | null;
}

export type TurretLayer = ReturnType<typeof createTurretLayer>;

export function createTurretLayer(gl: WebGL2RenderingContext, skin: Program, shadow: Program) {
  const flatNormal = createPlainTexture(gl, FLAT_NORMAL);
  const plainSurface = createPlainTexture(gl, PLAIN_SURFACE);
  const skinUniforms: Uniforms = {
    mounted: skin.uniform('mounted'),
    clip: skin.uniform('baseClip'),
    decals: skin.uniform('decalCount'),
  };
  const shadowMounted = shadow.uniform('mounted');
  const poseUniforms = (program: Program): PoseUniforms => ({
    turns: program.uniform('turretTurns'),
    shifts: program.uniform('turretShifts'),
  });
  const skinPose = poseUniforms(skin);
  const shadowPose = poseUniforms(shadow);
  const posed = (
    { turns, shifts }: PoseUniforms,
    { turns: turned, shifts: shifted }: { turns: Float32Array; shifts: Float32Array }
  ) => {
    gl.uniform4fv(turns, turned, 0, TURN_LENGTH);
    gl.uniform3fv(shifts, shifted, 0, SHIFT_LENGTH);
  };
  let warp: WarpKind = 'rest';
  const paintTurret = ({ model }: Draw) => {
    gl.uniform1f(skinUniforms.clip, model.clip);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, model.maps[1]);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, model.maps[2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, model.maps[0]);
  };
  const models = new Map<LoadedTurret, Model>();
  const buffers: WebGLBuffer[] = [];
  let draws: Draw[] = [];
  let aimed: ReadonlyMap<LoadedTurret, GunRig[]> | null = null;

  const partBuffer = (parts: Uint8Array): WebGLBuffer => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(parts), gl.STATIC_DRAW);
    return buffer;
  };

  const upload = (turret: LoadedTurret): Model => {
    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, turret.mesh.vertexData, gl.STATIC_DRAW);
    const indices = gl.createBuffer();
    const holder = gl.createVertexArray();
    gl.bindVertexArray(holder);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, turret.mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    gl.deleteVertexArray(holder);
    const [skinMap, surface, normal] = turret.maps;
    const maps: Model['maps'] = [
      normal ? createTexture(gl, [normal]) : flatNormal,
      createTexture(gl, [skinMap]),
      surface ? createTexture(gl, [surface]) : plainSurface,
    ];
    for (const map of turret.maps) map?.close();
    const poser = turretPoser(turret.pose, turret.mesh.vertices, warp);
    return {
      vertices,
      indices,
      count: turret.mesh.indices.length,
      maps,
      clip: turret.clip,
      poser,
      bones: poser ? partBuffer(poser.bones) : null,
      gunBones: null,
    };
  };

  const vertexArray = (
    model: Model,
    bones: WebGLBuffer | null,
    instances: WebGLBuffer,
    first: number
  ) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, model.vertices);
    [3, 3, 2].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, i * 12);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, model.indices);
    if (bones) {
      gl.bindBuffer(gl.ARRAY_BUFFER, bones);
      gl.enableVertexAttribArray(11);
      gl.vertexAttribPointer(11, 1, gl.FLOAT, false, 4, 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    const instanced = (location: number, size: number, offset: number) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE, first * STRIDE + offset);
      gl.vertexAttribDivisor(location, 1);
    };
    for (let column = 0; column < 4; column++) instanced(4 + column, 4, column * 16);
    for (let column = 0; column < 3; column++) instanced(8 + column, 3, 64 + column * 12);
    instanced(3, 1, 100);
    gl.bindVertexArray(null);
    return array;
  };

  const each = (
    mounted: WebGLUniformLocation | null,
    pose: PoseUniforms,
    paint?: (turret: Draw) => void
  ) => {
    gl.uniform1i(mounted, 1);
    for (let i = 0; i < draws.length; i++) {
      const turret = draws[i]!;
      gl.frontFace(turret.mirrored ? gl.CW : gl.CCW);
      paint?.(turret);
      const { model, instances, first, guns } = turret;
      const drawn = (array: WebGLVertexArrayObject, count: number) => {
        gl.bindVertexArray(array);
        gl.drawElementsInstanced(gl.TRIANGLES, model.count, gl.UNSIGNED_INT, 0, count);
      };
      const rigs = aimed?.get(turret.turret);
      if (!rigs) {
        posed(pose, model.poser ?? STILL);
        drawn(turret.vertexArray, instances);
        continue;
      }
      for (let gun = 0; gun < instances; gun++) {
        posed(pose, rigs[first + gun]!);
        guns[gun] ??= vertexArray(model, model.gunBones, turret.buffer, first + gun);
        drawn(guns[gun]!, 1);
      }
    }
    gl.bindVertexArray(null);
    gl.frontFace(gl.CCW);
    gl.uniform1i(mounted, 0);
  };

  return {
    set(placed: PlacedTurrets[]) {
      aimed = null;
      for (const { vertexArray, guns } of draws)
        for (const array of [vertexArray, ...guns]) gl.deleteVertexArray(array);
      for (const buffer of buffers.splice(0)) gl.deleteBuffer(buffer);
      draws = placed.flatMap(({ turret, mounts }) => {
        let model = models.get(turret);
        if (!model) {
          model = upload(turret);
          models.set(turret, model);
        }
        const buffer = gl.createBuffer();
        buffers.push(buffer);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, mounts.data, gl.STATIC_DRAW);
        const plain = mounts.count - mounts.mirrored;
        const group = (first: number, instances: number, mirrored: boolean): Draw[] =>
          instances > 0
            ? [
                {
                  turret,
                  model,
                  buffer,
                  first,
                  vertexArray: vertexArray(model, model.bones, buffer, first),
                  guns: [],
                  instances,
                  mirrored,
                },
              ]
            : [];
        return [...group(0, plain, false), ...group(plain, mounts.mirrored, true)];
      });
    },
    dropUnplaced() {
      const placed = new Set(draws.map(({ turret }) => turret));
      for (const [turret, { vertices, indices, bones, gunBones, maps }] of models) {
        if (placed.has(turret)) continue;
        for (const buffer of [vertices, indices, bones, gunBones]) gl.deleteBuffer(buffer);
        for (const map of maps) if (map !== flatNormal && map !== plainSurface) gl.deleteTexture(map);
        models.delete(turret);
      }
    },
    arm(turret: LoadedTurret, vertices: Uint8Array) {
      const model = models.get(turret);
      if (!model || model.gunBones) return;
      model.gunBones = partBuffer(vertices);
    },
    aim(rigs: ReadonlyMap<LoadedTurret, GunRig[]> | null) {
      aimed = rigs;
    },
    draw() {
      if (draws.length === 0) return;
      gl.uniform1i(skinUniforms.decals, 0);
      each(skinUniforms.mounted, skinPose, paintTurret);
    },
    shadow() {
      if (draws.length > 0) each(shadowMounted, shadowPose);
    },
    get count() {
      return draws.length;
    },
    setWarp(kind: WarpKind, animate: boolean, starts: number, now: number) {
      warp = kind;
      for (const { poser } of models.values()) poser?.request(kind, animate, starts, now);
    },
    moving(seconds: number) {
      let moving = false;
      for (const { poser } of models.values()) moving = (poser?.moving(seconds) ?? false) || moving;
      return moving;
    },
    pose(now: number, loop: number | null) {
      for (const { poser } of models.values()) poser?.pose(now, loop);
    },
  };
}

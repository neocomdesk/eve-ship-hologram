import type { TriangleRun } from './areaDraws.ts';
import { CLOAK_SHADERS } from './cloakShaders.ts';
import { addingLight, createProgram, createTexture, createVolume, type Program } from './gl.ts';
import type { ActiveModule, LookPart, ModuleLook } from './moduleLooks.ts';
import { createRuns, type Runs } from './moduleRuns.ts';
import {
  armorShaders,
  overlayShaders,
  SHIELD_RINGS,
  SHIELD_SIDES,
  shieldShaders,
} from './moduleShaders.ts';
import type { EffectBatch } from './effectLayer.ts';
import { poseLayers, scaledDraws } from './played.ts';
import type { Posed } from './pose.ts';
import type { Shaders } from './shaders.ts';
import { playedLook, type PlayedStretch } from './weapon.ts';

const NEARER = -1;
const BURST_REACH = 3;
const INDEX_BYTES = 4;
type LayerLook = Exclude<ModuleLook, { kind: 'cloak' }>;
type HullKind = Exclude<LayerLook['kind'], 'burst'>;

const LOOK_SHADERS: Record<HullKind, Shaders> = {
  shield: shieldShaders,
  armor: armorShaders,
  overlay: overlayShaders,
};

export const moduleShaders = (modules: readonly ActiveModule[]): Shaders[] => [
  ...new Set(
    modules.flatMap(({ look }) => {
      if (!look || look.kind === 'burst') return [];
      return look.kind === 'cloak' ? CLOAK_SHADERS : [LOOK_SHADERS[look.kind]];
    })
  ),
];

interface Shown {
  look: LayerLook;
  textures: WebGLTexture[][];
  runs: Runs;
  hardening: Runs | null;
  played: ((since: number) => PlayedStretch[]) | null;
  burst: EffectBatch | null;
}

export interface ModuleDraw {
  time: number;
  fill: number;
  away: number;
  hull: readonly TriangleRun[];
  posed: Pick<Posed, 'turns' | 'shifts'> | null;
}

const partsOf = (look: LayerLook): LookPart[] => {
  if (look.kind === 'burst') return [];
  return look.kind === 'overlay' ? look.layers : [look];
};

export function createModuleLayer(
  gl: WebGL2RenderingContext,
  batch: () => EffectBatch,
  { centre, size, radius }: { centre: ArrayLike<number>; size: number; radius: number }
) {
  const programs = new Map<HullKind, Program>();
  const shown = new Map<LayerLook, Shown>();
  const empty = gl.createVertexArray();
  const programOf = (kind: HullKind) => {
    const known = programs.get(kind);
    if (known) return known;
    const program = createProgram(gl, LOOK_SHADERS[kind]);
    gl.useProgram(program.program);
    gl.uniform1i(program.uniform('noise'), 0);
    gl.uniform1i(program.uniform('ramp'), 1);
    gl.uniform3f(program.uniform('centre'), centre[0]!, centre[1]!, centre[2]!);
    gl.uniform1f(program.uniform('size'), size);
    gl.uniform1f(program.uniform('radius'), radius);
    programs.set(kind, program);
    return program;
  };
  const showing = (look: LayerLook): Shown => {
    const known = shown.get(look);
    if (known) return known;
    const made: Shown = {
      look,
      textures: partsOf(look).map(({ maps }) => [createVolume(gl, maps[0]!), createTexture(gl, [maps[1]!])]),
      runs: createRuns(),
      hardening: look.kind === 'shield' ? createRuns() : null,
      played:
        look.kind === 'overlay'
          ? playedLook({ stretches: look.layers.map((layer) => ({ ...layer, delay: 0 })) })
          : null,
      burst: null,
    };
    if (look.kind === 'burst') {
      made.burst = batch();
      made.burst.set([scaledDraws(look.draws, (BURST_REACH * radius) / size)]);
    }
    shown.set(look, made);
    return made;
  };
  const bind = (textures: WebGLTexture[]) => {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[1]!);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, textures[0]!);
  };
  const busy = () =>
    [...shown.values()].some(({ runs, hardening }) => runs.busy || hardening?.busy);

  const drawShield = ({ look, textures, runs, hardening }: Shown, program: Program, fill: number) => {
    if (look.kind !== 'shield') return;
    const kicks = [runs.kick(), hardening!.kick()] as const;
    if (Math.max(...kicks) <= 0) return;
    const [x, y, z, wide, tall, long, reach] = look.shape as [number, number, number, number, number, number, number];
    bind(textures[0]!);
    gl.uniform4fv(program.uniform('constants[0]'), look.constants.flat());
    gl.uniform3f(program.uniform('middle'), x, y, z);
    gl.uniform3f(program.uniform('radii'), wide, tall, long);
    gl.uniform1f(program.uniform('radius'), reach);
    gl.uniform2f(program.uniform('kicks'), ...kicks);
    gl.uniform1f(program.uniform('fill'), fill);
    gl.bindVertexArray(empty);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (SHIELD_SIDES + 1), SHIELD_RINGS);
    gl.bindVertexArray(null);
  };
  const drawHull = (
    program: Program,
    textures: WebGLTexture[],
    constants: ArrayLike<number>,
    fill: number,
    hull: readonly TriangleRun[]
  ) => {
    if (fill <= 0) return;
    bind(textures);
    gl.uniform4fv(program.uniform('constants[0]'), constants as Float32Array);
    gl.uniform1f(program.uniform('fill'), fill);
    for (const { first, count } of hull)
      gl.drawElements(gl.TRIANGLES, count * 3, gl.UNSIGNED_INT, first * INDEX_BYTES * 3);
  };

  return {
    run(modules: readonly ActiveModule[], moving: boolean) {
      for (const { look } of modules) if (look && look.kind !== 'cloak') showing(look);
      for (const { look, runs, hardening } of shown.values()) {
        const own = modules.filter((module) => module.look === look);
        const hardens = own.filter(({ kind }) => kind === 'shieldHardener');
        runs.want(hardening ? own.filter((module) => !hardens.includes(module)) : own, moving);
        hardening?.want(hardens, moving);
      }
    },
    get busy() {
      return busy();
    },
    advance(elapsed: number, moving: boolean) {
      for (const { runs, hardening } of shown.values()) {
        runs.advance(elapsed, moving);
        hardening?.advance(elapsed, moving);
      }
    },
    draw(select: (program: Program) => void, { time, fill, away, hull, posed }: ModuleDraw) {
      if (fill <= 0 || !busy()) return;
      addingLight(gl, true);
      gl.bindVertexArray(null);
      gl.enable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(NEARER, NEARER);
      for (const one of shown.values()) {
        const { look, textures, runs, hardening, played } = one;
        if (!runs.busy && !hardening?.busy) continue;
        if (look.kind === 'burst') continue;
        const program = programOf(look.kind);
        select(program);
        gl.uniform1f(program.uniform('time'), time);
        if (look.kind === 'shield') {
          drawShield(one, program, fill);
          continue;
        }
        if (posed) {
          gl.uniform4fv(program.uniform('boneTurns'), posed.turns);
          gl.uniform3fv(program.uniform('boneShifts'), posed.shifts);
        }
        if (look.kind !== 'overlay') {
          gl.uniform1f(program.uniform('radius'), look.shape[6]!);
          drawHull(program, textures[0]!, look.constants.flat(), fill * runs.level(), hull);
          continue;
        }
        for (const { time: since, strength } of runs.plays(look.length))
          played!(since).forEach(({ constants }, i) =>
            drawHull(program, textures[i]!, constants, fill * strength, hull)
          );
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.disable(gl.CULL_FACE);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D, null);
      addingLight(gl, false);
      for (const { look, runs, burst } of shown.values()) {
        if (look.kind !== 'burst') continue;
        for (const { time: since, strength } of runs.plays(look.length)) {
          burst!.pose((layers) => poseLayers(layers, look.times, since));
          burst!.draw(select, time, fill * strength * (1 - away));
        }
      }
    },
  };
}

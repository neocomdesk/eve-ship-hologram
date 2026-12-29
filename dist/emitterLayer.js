import { firedClock, } from "./emitters.js";
import { emitterShaders } from "./emitterShaders.js";
import { addingLight, createProgram, createTextureMemo } from "./gl.js";
const NOISE_CELLS = 32;
const NOISE_UNIT = 3;
const UNIT_LAYERS = [1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0];
const KINDS = { gpu: 0, sprite: 1, mask: 2 };
const NO_PULL = [0, 0, 0, 0];
const STEPS = 32;
const LITE_STEPS = 8;
const LITE_SHARE = 0.5;
const shared = new WeakMap();
function remembering({ program, uniform }) {
    const known = new Map();
    return {
        program,
        uniform(name) {
            let at = known.get(name);
            if (at === undefined)
                known.set(name, (at = uniform(name)));
            return at;
        },
    };
}
function programOf(gl) {
    const known = shared.get(gl);
    if (known)
        return known;
    const made = remembering(createProgram(gl, emitterShaders));
    gl.useProgram(made.program);
    ['map0', 'map1', 'map2', 'noise'].forEach((name, unit) => gl.uniform1i(made.uniform(name), unit));
    shared.set(gl, made);
    return made;
}
export function createEmitterLayer(gl, waits = false) {
    let program = null;
    let uniform = () => null;
    const array = gl.createVertexArray();
    const textures = createTextureMemo(gl);
    let volumes = new Map();
    const volumeOf = (image) => {
        const known = volumes.get(image);
        if (known)
            return known;
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_3D, texture);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA, NOISE_CELLS, NOISE_CELLS, NOISE_CELLS, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        volumes.set(image, texture);
        return texture;
    };
    let set = null;
    let flat = [];
    let noises = [];
    let shown = null;
    const clear = () => {
        textures.clear();
        for (const texture of volumes.values())
            gl.deleteTexture(texture);
        volumes = new Map();
        set = null;
        flat = [];
        noises = [];
    };
    const common = (emitter, share) => {
        gl.uniform1i(uniform('kind'), KINDS[emitter.kind]);
        const slots = Math.ceil(emitter.slots * share);
        gl.uniform1f(uniform('rate'), (emitter.rate * slots) / emitter.slots);
        gl.uniform1f(uniform('slots'), slots);
        gl.uniform2fv(uniform('life'), emitter.life);
        gl.uniform1fv(uniform('burst[0]'), emitter.burst ?? new Array(10).fill(0));
        gl.uniform3fv(uniform('at'), emitter.at);
        gl.uniform2fv(uniform('speed'), emitter.speed);
        gl.uniform1f(uniform('drag'), emitter.drag);
        gl.uniform1f(uniform('stretch'), emitter.stretch);
        gl.uniform4fv(uniform('attractor'), emitter.attractor ?? NO_PULL);
        gl.uniform4fv(uniform('colours[0]'), emitter.colours);
    };
    const gpu = (emitter) => {
        gl.uniform3fv(uniform('direction'), emitter.direction);
        gl.uniform2fv(uniform('cone'), emitter.cone);
        gl.uniform1f(uniform('ball'), emitter.radius);
        gl.uniform4f(uniform('sizes'), ...emitter.sizes, emitter.variance);
        gl.uniform1f(uniform('exponent'), emitter.exponent);
        gl.uniform1f(uniform('tile'), emitter.tile);
        gl.uniform1f(uniform('gravity'), emitter.gravity);
        gl.uniform2fv(uniform('turbulence'), emitter.turbulence);
        gl.uniform3f(uniform('push'), 0, 0, 0);
    };
    const sprite = (emitter) => {
        gl.uniformMatrix3fv(uniform('basis'), false, emitter.basis);
        gl.uniform3fv(uniform('spawn'), emitter.spawn);
        gl.uniformMatrix3fv(uniform('aim'), false, emitter.aim);
        gl.uniform2fv(uniform('radii'), emitter.radius);
        gl.uniform2fv(uniform('phi'), emitter.phi);
        gl.uniform2fv(uniform('theta'), emitter.theta);
        gl.uniform4fv(uniform('bounds'), emitter.size);
        gl.uniform2fv(uniform('turn'), emitter.turn);
        gl.uniform2fv(uniform('spin'), emitter.spin);
        gl.uniform2fv(uniform('cell'), emitter.cell);
        gl.uniform2fv(uniform('mass'), emitter.mass);
        gl.uniform1f(uniform('midpoint'), emitter.midpoint);
        gl.uniform4fv(uniform('factors'), emitter.factors);
        gl.uniform1f(uniform('ramp'), emitter.ramp);
        gl.uniform4fv(uniform('distanceScale'), emitter.distance ?? [0, 1, 1, 1]);
        gl.uniform4fv(uniform('layers[0]'), emitter.layers ?? UNIT_LAYERS);
        gl.uniform1f(uniform('gravity'), 0);
        gl.uniform3fv(uniform('push'), emitter.push ?? [0, 0, 0]);
        gl.uniform2f(uniform('turbulence'), 0, 0);
    };
    return {
        set(next) {
            clear();
            set = next;
            if (next.emitters.length > 0 && program === null) {
                program = programOf(gl);
                ({ uniform } = program);
            }
            for (const { kind, maps } of next.emitters) {
                const planes = kind === 'gpu' ? maps.slice(0, 1) : maps;
                flat.push(planes.map((image) => {
                    const texture = textures.of(image);
                    gl.bindTexture(gl.TEXTURE_2D, texture);
                    const wrap = kind === 'gpu' ? gl.CLAMP_TO_EDGE : gl.REPEAT;
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
                    return texture;
                }));
                noises.push(kind === 'gpu' ? volumeOf(maps[1]) : null);
            }
        },
        clear,
        restart(at) {
            shown = at;
        },
        draw(select, time, fill, lite = false) {
            if (!set || !program || set.emitters.length === 0)
                return;
            const share = lite ? LITE_SHARE : 1;
            addingLight(gl, true);
            gl.bindVertexArray(array);
            select(program);
            gl.uniform1i(uniform('maxSteps'), lite ? LITE_STEPS : STEPS);
            if (waits && shown === null)
                return;
            if (time > 0)
                shown ??= time;
            const since = time - (shown ?? time);
            gl.uniform1f(uniform('fill'), fill);
            gl.uniform3fv(uniform('centre'), set.centre);
            gl.uniform1f(uniform('size'), set.size);
            set.emitters.forEach((emitter, i) => {
                const clock = emitter.start === undefined ? time : firedClock(emitter, since);
                if (clock === null)
                    return;
                gl.uniform1f(uniform('time'), clock);
                common(emitter, share);
                const count = Math.ceil(emitter.slots * share);
                gl.uniform1f(uniform('seed'), i + 1);
                if (emitter.kind === 'gpu')
                    gpu(emitter);
                else
                    sprite(emitter);
                flat[i].forEach((texture, unit) => {
                    gl.activeTexture(gl.TEXTURE0 + unit);
                    gl.bindTexture(gl.TEXTURE_2D, texture);
                });
                gl.activeTexture(gl.TEXTURE0 + NOISE_UNIT);
                gl.bindTexture(gl.TEXTURE_3D, noises[i]);
                if (emitter.kind === 'gpu' || emitter.factors[2] > 0) {
                    gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
                    gl.uniform1f(uniform('darken'), 1);
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
                    gl.blendFunc(gl.ONE, gl.ONE);
                }
                gl.uniform1f(uniform('darken'), 0);
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
            });
            gl.activeTexture(gl.TEXTURE0 + NOISE_UNIT);
            gl.bindTexture(gl.TEXTURE_3D, null);
            for (let unit = 2; unit >= 0; unit--) {
                gl.activeTexture(gl.TEXTURE0 + unit);
                gl.bindTexture(gl.TEXTURE_2D, null);
            }
            addingLight(gl, false);
        },
    };
}

import { addingLight, createProgram, createTexture, createVolume, depthCopy } from "./gl.js";
import { atSpeed, launchMissile, MISSILE_MAPS, PUFF_FLOATS, puffsAlong, turnedFrom, } from "./missile.js";
import { missileLightShaders, missileShaders, trailShaders } from "./missileShaders.js";
import { createPuffRing } from "./puffs.js";
const CAPACITY = 16384;
const FLOAT_BYTES = 4;
const BOX_CORNERS = 14;
const BIRTH = 3;
export function createMissileLayer(gl, { centre, size }, random = Math.random) {
    const sceneDepth = depthCopy(gl);
    const stocks = new Map();
    let launched = new WeakMap();
    let flying = [];
    let clock = 0;
    let sun = [0, 1, 0];
    let bare = null;
    let programs = null;
    const off = (point) => [0, 1, 2].map((axis) => point[axis] - centre[axis]);
    const made = () => {
        if (programs)
            return programs;
        programs = {
            body: createProgram(gl, missileShaders),
            light: createProgram(gl, missileLightShaders),
            trail: createProgram(gl, trailShaders),
        };
        for (const { program, uniform } of Object.values(programs)) {
            gl.useProgram(program);
            gl.uniform1f(uniform('size'), size);
        }
        gl.useProgram(programs.light.program);
        gl.uniform1i(programs.light.uniform('noise'), 1);
        gl.useProgram(programs.trail.program);
        gl.uniform1i(programs.trail.uniform('clouds'), 1);
        gl.uniform3f(programs.trail.uniform('centre'), centre[0], centre[1], centre[2]);
        return programs;
    };
    const smokeOf = (trail) => {
        const buffer = gl.createBuffer();
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, CAPACITY * PUFF_FLOATS * FLOAT_BYTES, gl.DYNAMIC_DRAW);
        for (const at of [0, 1]) {
            gl.enableVertexAttribArray(at);
            gl.vertexAttribDivisor(at, 1);
        }
        gl.bindVertexArray(null);
        return { trail, ring: createPuffRing(CAPACITY, trail.life[1]), buffer, array };
    };
    const leave = (smoke, puffs) => {
        const rows = new Float32Array(puffs);
        let taken = 0;
        gl.bindBuffer(gl.ARRAY_BUFFER, smoke.buffer);
        for (const { first, count } of smoke.ring.add(puffs.length / PUFF_FLOATS, clock)) {
            gl.bufferSubData(gl.ARRAY_BUFFER, first * PUFF_FLOATS * FLOAT_BYTES, rows, taken * PUFF_FLOATS, count * PUFF_FLOATS);
            taken += count;
        }
    };
    const launch = ({ firing, weapon, speed, to, stretches }) => {
        const stock = stocks.get(weapon);
        if (!stock)
            return;
        const gone = launched.get(firing) ?? new Set();
        launched.set(firing, gone);
        for (const { stretch, time, from, facing } of stretches) {
            if (time < 0 || gone.has(stretch))
                continue;
            gone.add(stretch);
            flying.push({
                stock,
                flight: launchMissile(atSpeed(stock.missile, speed), { from, facing }, to, random),
                carried: stock.smokes.map(() => 0),
            });
        }
    };
    const smoking = () => [...stocks.values()].some(({ smokes }) => smokes.some(({ ring }) => ring.live(clock).length > 0));
    const clear = () => {
        flying = [];
        launched = new WeakMap();
        for (const { smokes } of stocks.values())
            for (const { ring } of smokes)
                ring.clear();
    };
    const bind = (unit, texture, target = gl.TEXTURE_2D) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(target, texture);
    };
    const drawBodies = (select, { body }, fill) => {
        select(body);
        gl.bindVertexArray(bare);
        gl.uniform1f(body.uniform('fill'), fill);
        gl.uniform3f(body.uniform('keyDirection'), sun[0], sun[1], sun[2]);
        for (const { stock, flight } of flying) {
            const { missile, maps } = stock;
            bind(0, maps.skin);
            gl.uniform2f(body.uniform('body'), missile.width, missile.length);
            gl.uniform3fv(body.uniform('tail'), off(flight.at));
            gl.uniform3fv(body.uniform('forward'), flight.forward);
            gl.uniform3fv(body.uniform('across'), turnedFrom(flight.forward, [1, 0, 0]));
            gl.uniform3fv(body.uniform('up'), turnedFrom(flight.forward, [0, 1, 0]));
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, BOX_CORNERS);
        }
    };
    const drawTrails = (select, { trail: program }, fill) => {
        select(program);
        const { uniform } = program;
        gl.uniform1f(uniform('time'), clock);
        gl.uniform1f(uniform('fill'), fill);
        gl.uniform2f(uniform('pixels'), gl.drawingBufferWidth, gl.drawingBufferHeight);
        for (const { maps, smokes } of stocks.values()) {
            bind(1, maps.clouds, gl.TEXTURE_3D);
            bind(0, maps.atlas);
            for (const { trail, ring, array, buffer } of [...smokes].reverse()) {
                const runs = ring.live(clock);
                if (runs.length === 0)
                    continue;
                gl.uniform2fv(uniform('life'), trail.life);
                gl.uniform4fv(uniform('sizes'), trail.sizes);
                gl.uniform4fv(uniform('colors[0]'), trail.colors.flat());
                gl.uniform2fv(uniform('swirl'), trail.swirl);
                for (const name of ['bend', 'tile', 'spin', 'drag', 'fall'])
                    gl.uniform1f(uniform(name), trail[name]);
                gl.bindVertexArray(array);
                gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
                for (const { first, count } of runs) {
                    for (const at of [0, 1])
                        gl.vertexAttribPointer(at, 4, gl.FLOAT, false, PUFF_FLOATS * FLOAT_BYTES, (first * PUFF_FLOATS + at * 4) * FLOAT_BYTES);
                    gl.colorMask(true, true, true, false);
                    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
                    gl.uniform1f(uniform('covers'), 0);
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
                    gl.colorMask(false, false, false, true);
                    gl.blendEquation(gl.MAX);
                    gl.uniform1f(uniform('covers'), 1);
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
                    gl.blendEquation(gl.FUNC_ADD);
                    gl.colorMask(true, true, true, true);
                }
            }
        }
        bind(1, null, gl.TEXTURE_3D);
    };
    const drawLights = (select, { light }, fill) => {
        select(light);
        gl.bindVertexArray(bare);
        gl.uniform1f(light.uniform('time'), clock);
        gl.uniform1f(light.uniform('fill'), fill);
        gl.uniform1f(light.uniform('aspect'), gl.drawingBufferWidth / gl.drawingBufferHeight);
        for (const { stock, flight } of flying) {
            bind(1, stock.maps.noise);
            bind(0, stock.maps.glow);
            for (const { at, color, scale, rate, flat, falloff } of stock.missile.lights) {
                const arm = turnedFrom(flight.forward, at);
                gl.uniform3fv(light.uniform('spot'), off(arm.map((value, axis) => value + flight.at[axis])));
                gl.uniform2fv(light.uniform('scale'), scale);
                gl.uniform3f(light.uniform('blink'), rate, flat, falloff);
                gl.uniform3fv(light.uniform('color'), color);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            }
        }
        bind(1, null);
    };
    return {
        load({ weapon, maps }) {
            const { missile } = weapon.look;
            if (!missile || stocks.has(weapon))
                return;
            made();
            bare ??= gl.createVertexArray();
            const images = maps;
            const loaded = MISSILE_MAPS.map((name, i) => name === 'clouds' ? createVolume(gl, images[i]) : createTexture(gl, [images[i]]));
            stocks.set(weapon, {
                missile,
                maps: Object.fromEntries(MISSILE_MAPS.map((name, i) => [name, loaded[i]])),
                smokes: missile.trails.map(smokeOf),
            });
        },
        clear,
        setSun(towards) {
            sun = towards;
        },
        get busy() {
            return flying.length > 0 || smoking();
        },
        advance(elapsed, moving, shots, target) {
            if (!moving)
                return clear();
            if (flying.length === 0 && !smoking())
                clock = 0;
            clock += elapsed;
            for (const shot of shots)
                launch(shot);
            for (const { stock, flight, carried } of flying) {
                flight.step(elapsed, target);
                stock.smokes.forEach((smoke, i) => {
                    const left = puffsAlong(smoke.trail, flight.wake, { now: clock, elapsed, carried: carried[i] }, random);
                    carried[i] = left.carried;
                    if (left.puffs.length === 0)
                        return;
                    for (let at = 0; at < left.puffs.length; at += PUFF_FLOATS)
                        for (let axis = 0; axis < BIRTH; axis++)
                            left.puffs[at + axis] -= centre[axis];
                    leave(smoke, left.puffs);
                });
            }
            flying = flying.filter(({ flight }) => !flight.done);
        },
        draw(select, fill) {
            if (fill <= 0 || (flying.length === 0 && !smoking()))
                return;
            const ready = made();
            if (flying.length > 0) {
                drawBodies(select, ready, fill);
                sceneDepth.spoil();
            }
            gl.enable(gl.BLEND);
            gl.depthMask(false);
            drawTrails(select, ready, fill);
            addingLight(gl, true);
            drawLights(select, ready, fill);
            addingLight(gl, false);
        },
    };
}

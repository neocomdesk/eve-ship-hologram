import { LITE_STEPS, NOISE_UNIT, nameUnits, remembering, setEmitter, STEPS } from "./emitterLayer.js";
import { sparkShaders } from "./emitterShaders.js";
import { addingLight, createProgram, createTextureMemo, depthCopy, drawOver } from "./gl.js";
import { createPuffRing } from "./puffs.js";
import { rowAt, SPARK_FLOATS, sparkClock, sparkPlace, sparkSource } from "./sparks.js";
const FLOAT_BYTES = 4;
const COLUMNS = [0, 1, 2, 3];
const GUNS = 8;
const DEPTH_UNIT = NOISE_UNIT + 1;
const [LEAST_ROOM, MOST_ROOM] = [64, 8192];
const STILL = [0, 0, 0];
export function createSparkLayer(gl, { centre, size }, random = Math.random) {
    const stocks = new Map();
    const textures = createTextureMemo(gl);
    const sceneDepth = depthCopy(gl);
    let sources = new WeakMap();
    let program = null;
    let clock = 0;
    const made = () => {
        if (program)
            return program;
        program = remembering(createProgram(gl, sparkShaders));
        gl.useProgram(program.program);
        nameUnits(gl, program.uniform);
        gl.uniform1i(program.uniform('sceneDepth'), DEPTH_UNIT);
        gl.uniform3f(program.uniform('centre'), centre[0], centre[1], centre[2]);
        gl.uniform1f(program.uniform('size'), size);
        return program;
    };
    const stockOf = (spark) => {
        const room = Math.min(MOST_ROOM, Math.max(LEAST_ROOM, spark.slots * GUNS));
        const buffer = gl.createBuffer();
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, room * SPARK_FLOATS * FLOAT_BYTES, gl.DYNAMIC_DRAW);
        for (const at of COLUMNS) {
            gl.enableVertexAttribArray(at);
            gl.vertexAttribDivisor(at, 1);
        }
        gl.bindVertexArray(null);
        const isGpu = spark.kind === 'gpu';
        const maps = (isGpu ? spark.maps.slice(0, 1) : spark.maps).map((image) => {
            const texture = textures.of(image);
            const wrap = isGpu ? gl.CLAMP_TO_EDGE : gl.REPEAT;
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
            return texture;
        });
        const noise = isGpu ? textures.volume(spark.maps[1]) : null;
        return { spark, maps, noise, ring: createPuffRing(room, spark.life[1]), buffer, array, clock: 0 };
    };
    const all = () => [...stocks.values()].flat();
    const glowing = () => all().some(({ ring }) => ring.live(clock).length > 0);
    const leave = ({ ring, buffer }, puffs) => {
        const rows = new Float32Array(puffs);
        let taken = 0;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (const { first, count } of ring.add(puffs.length / SPARK_FLOATS, clock)) {
            gl.bufferSubData(gl.ARRAY_BUFFER, first * SPARK_FLOATS * FLOAT_BYTES, rows, taken * SPARK_FLOATS, count * SPARK_FLOATS);
            taken += count;
        }
    };
    const fire = (shot, elapsed) => {
        const own = stocks.get(shot.weapon);
        if (!own)
            return;
        const known = sources.get(shot.firing) ?? new Map();
        sources.set(shot.firing, known);
        for (const stock of own) {
            const [stretch, end] = stock.spark.place;
            const fired = shot.stretches.find((one) => one.stretch === stretch);
            const time = fired ? sparkClock(shot, fired.time) : null;
            if (!fired || time === null)
                continue;
            const state = known.get(stock) ?? { source: sparkSource(stock.spark), at: null };
            known.set(stock, state);
            stock.clock = time;
            const { axes, at } = sparkPlace(shot, fired, end);
            const { at: before } = state;
            const drift = before && elapsed > 0 ? at.map((value, i) => (value - before[i]) / elapsed) : STILL;
            state.at = at;
            const rows = state.source.emit(time, { axes, at, drift }, { now: clock, elapsed }, random);
            if (rows.length > 0)
                leave(stock, rows);
        }
    };
    const clear = () => {
        sources = new WeakMap();
        for (const { ring } of all())
            ring.clear();
    };
    const drawStock = ({ spark, maps, noise, ring, buffer, array, clock: fired }, seed) => {
        const runs = ring.live(clock);
        if (runs.length === 0)
            return;
        const { uniform } = made();
        setEmitter(gl, uniform, spark);
        gl.uniform1f(uniform('seed'), seed);
        gl.uniform1i(uniform('fluid'), spark.fluid ? 1 : 0);
        if (spark.fluid)
            gl.uniform1f(uniform('drag'), -spark.drag);
        gl.uniform1f(uniform('inherit'), spark.inherit ?? 1);
        if (spark.tints)
            gl.uniform4fv(uniform('colours[0]'), rowAt(spark.tints, fired).slice(1));
        maps.forEach((texture, unit) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, texture);
        });
        gl.activeTexture(gl.TEXTURE0 + NOISE_UNIT);
        gl.bindTexture(gl.TEXTURE_3D, noise);
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (const { first, count } of runs) {
            for (const at of COLUMNS)
                gl.vertexAttribPointer(at, 4, gl.FLOAT, false, SPARK_FLOATS * FLOAT_BYTES, (first * SPARK_FLOATS + at * 4) * FLOAT_BYTES);
            drawOver(gl, uniform('covers'), count);
        }
    };
    return {
        load({ weapon, sparks }) {
            if (!sparks || sparks.length === 0 || stocks.has(weapon))
                return;
            made();
            stocks.set(weapon, sparks.map(stockOf));
        },
        clear,
        get busy() {
            return glowing();
        },
        advance(elapsed, moving, shots) {
            if (stocks.size === 0)
                return;
            if (!moving)
                return clear();
            if (shots.length === 0 && !glowing())
                clock = 0;
            clock += elapsed;
            for (const shot of shots)
                fire(shot, elapsed);
        },
        draw(select, fill, lite = false) {
            if (fill <= 0 || !glowing())
                return;
            const { uniform } = made();
            gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
            gl.bindTexture(gl.TEXTURE_2D, sceneDepth.take().texture);
            addingLight(gl, true);
            select(made());
            gl.uniform1f(uniform('time'), clock);
            gl.uniform1f(uniform('fill'), fill);
            gl.uniform1i(uniform('maxSteps'), lite ? LITE_STEPS : STEPS);
            all().forEach((stock, i) => drawStock(stock, i + 1));
            gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
            gl.bindTexture(gl.TEXTURE_2D, null);
            gl.activeTexture(gl.TEXTURE0 + NOISE_UNIT);
            gl.bindTexture(gl.TEXTURE_3D, null);
            for (let unit = NOISE_UNIT - 1; unit >= 0; unit--) {
                gl.activeTexture(gl.TEXTURE0 + unit);
                gl.bindTexture(gl.TEXTURE_2D, null);
            }
            gl.bindVertexArray(null);
            addingLight(gl, false);
        },
    };
}

import { applyPulse, EFFECT_VERTEX_FLOATS, FLARE_FLOATS, layerOffsets, packEffects, warpWeight, } from "./effects.js";
import { addingLight, createProgram, createTextureMemo, depthCopy, } from "./gl.js";
import { createLive, flareWrites, layerWrites } from "./live.js";
import { loopAt } from "./motion.js";
import { createLines } from "./lineLayer.js";
import { createTraffic } from "./trafficLayer.js";
import { cubeShaders, volumeShaders } from "./deepShaders.js";
import { hazeShaders, motionShaders, twoColorShaders } from "./motionShaders.js";
import { effectShaders, flareShaders, glassShaders, PLANE_COVER } from "./shaders.js";
const FLOAT_BYTES = 4;
const VERTEX_BYTES = EFFECT_VERTEX_FLOATS * FLOAT_BYTES;
const FLARE_BYTES = FLARE_FLOATS * FLOAT_BYTES;
const INDEX_BYTES = 4;
const MASK_UNIT = 2;
const TRAFFIC_UNITS = [0, 1];
const DEPTH_UNIT = 3;
const SECOND_UNIT = 5;
const FLIPBOOK_UNIT = SECOND_UNIT;
const MOTION_SAMPLERS = [
    ['layer1', 0],
    ['layer2', 1],
    ['mask', 2],
    ['flipbook', FLIPBOOK_UNIT],
    ['ramp', FLIPBOOK_UNIT + 1],
    ['flow', FLIPBOOK_UNIT + 2],
];
const GLASS_SAMPLERS = [
    ['normalMap', 0],
    ['materialMap', 1],
    ['paintMap', 2],
    ['roughnessMap', SECOND_UNIT],
    ['glowMap', SECOND_UNIT + 1],
    ['mirrorSky', DEPTH_UNIT],
];
const PLACING_UNIFORMS = [
    'frame',
    'origin',
    'facing',
    'part',
    'transforms',
    'offsets',
    'axis',
];
const GLASS_UNIFORMS = [
    ...PLACING_UNIFORMS,
    'fill',
    'added',
    'slotDiffuse',
    'slotFresnel',
    'slotGloss',
    'glowColor',
];
const MOTION_UNIFORMS = [
    ...PLACING_UNIFORMS,
    'fresnel',
    'perVertex',
    'fill',
    'cover',
    'darken',
    'blended',
    'atlas',
    'colors',
    'clock',
    'interpolate',
    'ramped',
];
const TWO_COLOR_UNIFORMS = [...PLACING_UNIFORMS, 'inner', 'outer', 'fill', 'cover'];
const HAZE_UNIFORMS = [
    ...PLACING_UNIFORMS,
    'inner',
    'outer',
    'haze',
    'fill',
    'cover',
    'darken',
];
const CUBE_UNIFORMS = [
    ...PLACING_UNIFORMS,
    'tint',
    'alpha',
    'warp',
    'blended',
    'darken',
    'fill',
    'cover',
];
const VOLUME_UNIFORMS = [
    ...PLACING_UNIFORMS,
    'fresnel',
    'tint',
    'scrolls',
    'center',
    'around',
    'size',
    'clock',
    'fill',
    'cover',
];
const CUBE_SAMPLERS = [
    ['layer1', 0],
    ['layer2', 1],
    ['mask', 2],
    ['cube', SECOND_UNIT],
];
const VOLUME_SAMPLERS = [
    ['mask', 2],
    ['noise', SECOND_UNIT + 1],
];
const LAYER_UNIFORMS = [
    ...PLACING_UNIFORMS,
    'fill',
    'alpha',
    'blended',
    'darken',
    'cover',
    'tint',
    'fresnel',
    'single',
    'perVertex',
    'soft',
    'dual',
    'tint2',
    'alpha2',
    'fresnel2',
    'transforms2',
    'offsets2',
];
export function createEffectLayer(gl, sky) {
    const mesh = createProgram(gl, effectShaders);
    const flare = createProgram(gl, flareShaders);
    const glass = createProgram(gl, glassShaders);
    const motion = createProgram(gl, motionShaders);
    const twoColor = createProgram(gl, twoColorShaders);
    const hazed = createProgram(gl, hazeShaders);
    const cubed = createProgram(gl, cubeShaders);
    const volumed = createProgram(gl, volumeShaders);
    const traffic = createTraffic(gl, ...TRAFFIC_UNITS);
    const lines = createLines(gl, TRAFFIC_UNITS[0]);
    const located = (program, names) => Object.fromEntries(names.map((name) => [name, program.uniform(name)]));
    const onTwoColor = located(twoColor, TWO_COLOR_UNIFORMS);
    const onHaze = located(hazed, HAZE_UNIFORMS);
    gl.useProgram(glass.program);
    for (const [name, unit] of GLASS_SAMPLERS)
        gl.uniform1i(glass.uniform(name), unit);
    const onGlass = located(glass, GLASS_UNIFORMS);
    gl.useProgram(motion.program);
    for (const [name, unit] of MOTION_SAMPLERS)
        gl.uniform1i(motion.uniform(name), unit);
    const onMotion = located(motion, MOTION_UNIFORMS);
    gl.useProgram(cubed.program);
    for (const [name, unit] of CUBE_SAMPLERS)
        gl.uniform1i(cubed.uniform(name), unit);
    const onCube = located(cubed, CUBE_UNIFORMS);
    gl.useProgram(volumed.program);
    for (const [name, unit] of VOLUME_SAMPLERS)
        gl.uniform1i(volumed.uniform(name), unit);
    const onVolume = located(volumed, VOLUME_UNIFORMS);
    gl.useProgram(mesh.program);
    ['layer1', 'layer2', 'mask'].forEach((name, unit) => gl.uniform1i(mesh.uniform(name), unit));
    gl.uniform1i(mesh.uniform('sceneDepth'), DEPTH_UNIT);
    ['layer3', 'layer4', 'mask2'].forEach((name, unit) => gl.uniform1i(mesh.uniform(name), SECOND_UNIT + unit));
    const at = located(mesh, LAYER_UNIFORMS);
    const flareFill = flare.uniform('fill');
    gl.useProgram(flare.program);
    gl.uniform1i(flare.uniform('sceneDepth'), DEPTH_UNIT);
    const clamped = gl.createSampler();
    gl.samplerParameteri(clamped, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(clamped, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(clamped, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const place = (on, layer, time) => {
        applyPulse(layer, time);
        gl.frontFace(layer.mirrored !== layer.inside ? gl.CW : gl.CCW);
        gl.uniformMatrix3fv(on.frame, false, layer.frameNow);
        gl.uniform3fv(on.origin, layer.origin);
        gl.uniform1f(on.facing, layer.facing);
        gl.uniform3fv(on.axis, layer.axis);
        gl.uniform1i(on.part, layer.part);
        gl.uniform4fv(on.transforms, layer.transforms);
        gl.uniform2fv(on.offsets, layerOffsets(layer, time));
    };
    const drawGlass = (layer, shine, time, fill) => {
        place(onGlass, layer, time);
        gl.bindSampler(MASK_UNIT, null);
        [...layer.maps.entries(), ...shine.maps.map((map, i) => [SECOND_UNIT + i, map])].forEach(([unit, map]) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, map);
        });
        gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, sky());
        gl.uniform1f(onGlass.fill, fill);
        gl.uniform1f(onGlass.added, layer.blended ? 0 : 1);
        gl.uniform3fv(onGlass.slotDiffuse, shine.diffuse);
        gl.uniform3fv(onGlass.slotFresnel, shine.fresnel);
        gl.uniform1fv(onGlass.slotGloss, shine.gloss);
        gl.uniform3fv(onGlass.glowColor, shine.glow);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        if (layer.blended)
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
        gl.enable(gl.CULL_FACE);
        for (const side of [gl.FRONT, gl.BACK]) {
            gl.cullFace(side);
            gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
        }
        gl.blendFunc(gl.ONE, gl.ONE);
    };
    const drawMotion = (layer, moving, time, fill) => {
        place(onMotion, layer, time);
        gl.bindSampler(MASK_UNIT, clamped);
        layer.maps.forEach((map, unit) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, map);
        });
        moving.maps.forEach((map, unit) => {
            gl.activeTexture(gl.TEXTURE0 + FLIPBOOK_UNIT + unit);
            gl.bindTexture(gl.TEXTURE_2D, map);
        });
        const [power, factor, inner] = layer.fresnel;
        gl.uniform3f(onMotion.fresnel, power, moving.flash ? loopAt(moving.flash, time) : factor, inner);
        gl.uniform1f(onMotion.perVertex, 0);
        gl.uniform1f(onMotion.fill, fill);
        gl.uniform4fv(onMotion.atlas, moving.atlas);
        gl.uniform4fv(onMotion.colors, moving.colors);
        gl.uniform1f(onMotion.clock, moving.clock ? loopAt(moving.clock, time) : moving.time);
        gl.uniform1f(onMotion.interpolate, moving.interpolate);
        gl.uniform1f(onMotion.ramped, moving.ramp);
        gl.uniform1f(onMotion.cover, PLANE_COVER);
        gl.uniform1f(onMotion.blended, layer.blended ? 1 : 0);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        if (layer.twoSided)
            gl.disable(gl.CULL_FACE);
        else
            gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        const triangles = () => gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
        if (layer.blended) {
            gl.colorMask(true, true, true, false);
            gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(onMotion.darken, 1);
            triangles();
            gl.colorMask(true, true, true, true);
            gl.blendFunc(gl.ONE, gl.ONE);
        }
        gl.uniform1f(onMotion.darken, 0);
        triangles();
    };
    const drawTwoColor = (layer, colors, time, fill) => {
        place(onTwoColor, layer, time);
        gl.uniform4fv(onTwoColor.inner, colors.subarray(0, 4));
        gl.uniform4fv(onTwoColor.outer, colors.subarray(4));
        gl.uniform1f(onTwoColor.fill, fill);
        gl.uniform1f(onTwoColor.cover, PLANE_COVER);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
    };
    const drawHaze = (layer, haze, time, fill) => {
        place(onHaze, layer, time);
        gl.uniform4fv(onHaze.inner, haze.subarray(0, 4));
        gl.uniform4fv(onHaze.outer, haze.subarray(4, 8));
        gl.uniform4fv(onHaze.haze, haze.subarray(8));
        gl.uniform1f(onHaze.fill, fill);
        gl.uniform1f(onHaze.cover, PLANE_COVER);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.FRONT);
        const triangles = () => gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
        if (layer.blended) {
            gl.colorMask(true, true, true, false);
            gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(onHaze.darken, 1);
            triangles();
            gl.colorMask(true, true, true, true);
            gl.blendFunc(gl.ONE, gl.ONE);
        }
        gl.uniform1f(onHaze.darken, layer.blended ? 0 : -1);
        triangles();
        gl.cullFace(gl.BACK);
    };
    const drawCube = (layer, cube, time, fill) => {
        place(onCube, layer, time);
        gl.bindSampler(MASK_UNIT, null);
        layer.maps.forEach((map, unit) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, map);
        });
        gl.activeTexture(gl.TEXTURE0 + SECOND_UNIT);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube.maps[0]);
        gl.uniform3fv(onCube.tint, layer.color);
        gl.uniform1f(onCube.alpha, layer.alpha);
        gl.uniform3fv(onCube.warp, cube.warp);
        gl.uniform1f(onCube.blended, layer.blended ? 1 : 0);
        gl.uniform1f(onCube.fill, fill);
        gl.uniform1f(onCube.cover, PLANE_COVER);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        const triangles = () => gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
        if (layer.blended) {
            gl.colorMask(true, true, true, false);
            gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform1f(onCube.darken, 1);
            triangles();
            gl.colorMask(true, true, true, true);
            gl.blendFunc(gl.ONE, gl.ONE);
        }
        gl.uniform1f(onCube.darken, 0);
        triangles();
    };
    const drawVolume = (layer, volume, time, fill) => {
        place(onVolume, layer, time);
        gl.bindSampler(MASK_UNIT, null);
        gl.activeTexture(gl.TEXTURE0 + MASK_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, layer.maps[2]);
        gl.activeTexture(gl.TEXTURE0 + SECOND_UNIT + 1);
        gl.bindTexture(gl.TEXTURE_3D, volume.maps[0]);
        gl.uniform3fv(onVolume.fresnel, layer.fresnel);
        gl.uniform4fv(onVolume.tint, volume.tint);
        gl.uniform4fv(onVolume.scrolls, volume.scrolls);
        gl.uniform3fv(onVolume.center, volume.center);
        gl.uniform1f(onVolume.around, volume.round ? 1 : 0);
        gl.uniform1f(onVolume.size, volume.size);
        gl.uniform1f(onVolume.clock, time);
        gl.uniform1f(onVolume.fill, fill);
        gl.uniform1f(onVolume.cover, PLANE_COVER);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        if (layer.twoSided)
            gl.disable(gl.CULL_FACE);
        else
            gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
    };
    const drawSecond = (half, time) => {
        half.maps.forEach((map, unit) => {
            gl.activeTexture(gl.TEXTURE0 + SECOND_UNIT + unit);
            gl.bindTexture(gl.TEXTURE_2D, map);
        });
        gl.uniform3fv(at.tint2, half.color);
        gl.uniform1f(at.alpha2, half.alpha);
        gl.uniform3fv(at.fresnel2, half.fresnel);
        gl.uniform4fv(at.transforms2, half.transforms);
        gl.uniform2fv(at.offsets2, layerOffsets({ ...half, clamp: false }, time));
    };
    const sceneDepth = depthCopy(gl);
    const batch = (flying) => {
        const meshArray = gl.createVertexArray();
        const flareArray = gl.createVertexArray();
        const vertexBuffer = gl.createBuffer();
        const indexBuffer = gl.createBuffer();
        const flareBuffer = gl.createBuffer();
        gl.bindVertexArray(meshArray);
        gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
        [3, 3, 2].reduce((offset, size, attribute) => {
            gl.enableVertexAttribArray(attribute);
            gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, VERTEX_BYTES, offset * FLOAT_BYTES);
            return offset + size;
        }, 0);
        const flaresFrom = (first) => {
            gl.bindBuffer(gl.ARRAY_BUFFER, flareBuffer);
            for (const attribute of [0, 1, 2, 3, 4])
                gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, FLARE_BYTES, first * FLARE_BYTES + attribute * 16);
        };
        gl.bindVertexArray(flareArray);
        for (const attribute of [0, 1, 2, 3, 4]) {
            gl.enableVertexAttribArray(attribute);
            gl.vertexAttribDivisor(attribute, 1);
        }
        flaresFrom(0);
        gl.bindVertexArray(null);
        const textures = createTextureMemo(gl);
        let layers = [];
        let flareCount = 0;
        let flares = new Float32Array();
        let flareRuns = [0, 0, 0];
        let live = createLive([]);
        let flaresLive = false;
        const sendFlares = () => {
            gl.bindBuffer(gl.ARRAY_BUFFER, flareBuffer);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, flares);
        };
        return {
            set(sets) {
                textures.clear();
                const packed = packEffects(sets);
                gl.bindVertexArray(meshArray);
                gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
                gl.bufferData(gl.ARRAY_BUFFER, packed.vertices, gl.STATIC_DRAW);
                gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, packed.indices, gl.STATIC_DRAW);
                gl.bindVertexArray(null);
                gl.bindBuffer(gl.ARRAY_BUFFER, flareBuffer);
                flares = packed.flares;
                flaresLive = packed.flareLive.length > 0;
                gl.bufferData(gl.ARRAY_BUFFER, flares, flaresLive ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
                const uploaded = ([one, two, mask]) => [textures.of(one), textures.of(two), textures.of(mask)];
                layers = packed.layers.map((layer) => ({
                    ...layer,
                    maps: uploaded(layer.maps),
                    second: layer.second && { ...layer.second, maps: uploaded(layer.second.maps) },
                    motion: layer.motion && {
                        ...layer.motion,
                        maps: uploaded(layer.motion.maps),
                    },
                    cube: layer.cube && { ...layer.cube, maps: [textures.cube(layer.cube.maps)] },
                    volume: layer.volume && {
                        ...layer.volume,
                        maps: [textures.volume(layer.volume.maps[0])],
                    },
                    glass: layer.glass && {
                        ...layer.glass,
                        maps: [textures.of(layer.glass.maps[0]), textures.of(layer.glass.maps[1])],
                    },
                }));
                flareCount = packed.flareCount;
                live = createLive([
                    ...layers.flatMap((layer) => layer.live
                        ? [{ signals: layer.live.signals, writes: layerWrites(layer, layer.live.runs) }]
                        : []),
                    ...packed.flareLive.map(({ signals, runs, row }) => ({
                        signals,
                        writes: flareWrites(flares, row, FLARE_FLOATS, runs),
                    })),
                ]);
                if (flying) {
                    traffic.set(packed.traffic, (image) => textures.of(image));
                    lines.set(packed.lines, (image) => textures.of(image));
                }
                flareRuns = packed.flareRuns;
            },
            pose(change) {
                change(layers, flares);
                if (flareCount > 0)
                    sendFlares();
            },
            draw(select, time, fill, warp = 0, under = false, siege = 0, flight) {
                const chosen = layers.filter(({ solid, blended }) => (solid || blended) === under);
                const flaring = under ? 0 : flareCount;
                const flights = under || !flying ? 0 : traffic.sets;
                const ribbons = under || !flying ? 0 : lines.sets;
                if (chosen.length === 0 && flaring === 0 && flights === 0 && ribbons === 0)
                    return;
                if (live.apply(time) && flaresLive)
                    sendFlares();
                addingLight(gl, true);
                if (chosen.length > 0) {
                    select(mesh);
                    gl.bindVertexArray(meshArray);
                    let depth = null;
                    for (const layer of chosen) {
                        const weight = warpWeight(layer.warp, warp, siege, flight);
                        if (weight <= 0)
                            continue;
                        if (layer.lifted) {
                            gl.enable(gl.POLYGON_OFFSET_FILL);
                            gl.polygonOffset(-1, -4);
                        }
                        else
                            gl.disable(gl.POLYGON_OFFSET_FILL);
                        if (layer.motion) {
                            select(motion);
                            drawMotion(layer, layer.motion, time, fill * weight);
                            select(mesh);
                            continue;
                        }
                        if (layer.twoColor) {
                            select(twoColor);
                            drawTwoColor(layer, layer.twoColor, time, fill * weight);
                            select(mesh);
                            continue;
                        }
                        if (layer.haze) {
                            select(hazed);
                            drawHaze(layer, layer.haze, time, fill * weight);
                            select(mesh);
                            continue;
                        }
                        if (layer.cube) {
                            select(cubed);
                            drawCube(layer, layer.cube, time, fill * weight);
                            select(mesh);
                            continue;
                        }
                        if (layer.volume) {
                            select(volumed);
                            drawVolume(layer, layer.volume, time, fill * weight);
                            select(mesh);
                            continue;
                        }
                        if (layer.glass) {
                            select(glass);
                            drawGlass(layer, layer.glass, time, fill * weight);
                            select(mesh);
                            continue;
                        }
                        if (layer.solid)
                            gl.disable(gl.BLEND);
                        else
                            gl.enable(gl.BLEND);
                        gl.depthMask(layer.solid);
                        if (depth === null && layer.soft.some((value) => value !== 0)) {
                            gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
                            depth = sceneDepth.take().texture;
                            gl.bindTexture(gl.TEXTURE_2D, depth);
                        }
                        gl.uniform4fv(at.soft, layer.soft);
                        gl.uniform1f(at.cover, layer.solid ? 1 : PLANE_COVER);
                        gl.uniform1f(at.fill, fill * weight);
                        for (let unit = 0; unit < layer.maps.length; unit++) {
                            gl.activeTexture(gl.TEXTURE0 + unit);
                            gl.bindTexture(gl.TEXTURE_2D, layer.maps[unit]);
                        }
                        gl.bindSampler(MASK_UNIT, layer.clamp ? clamped : null);
                        if (layer.twoSided)
                            gl.disable(gl.CULL_FACE);
                        else
                            gl.enable(gl.CULL_FACE);
                        place(at, layer, time);
                        gl.uniform3fv(at.tint, layer.color);
                        gl.uniform3fv(at.fresnel, layer.fresnel);
                        gl.uniform1f(at.single, layer.single);
                        gl.uniform1f(at.perVertex, layer.perVertex ? 1 : 0);
                        gl.uniform1f(at.dual, layer.second ? 1 : 0);
                        if (layer.second)
                            drawSecond(layer.second, time);
                        gl.uniform1f(at.alpha, layer.alpha);
                        gl.uniform1f(at.blended, layer.blended ? 1 : 0);
                        const triangles = () => gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_INT, layer.first * INDEX_BYTES);
                        if (layer.blended) {
                            gl.colorMask(true, true, true, false);
                            gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
                            gl.uniform1f(at.darken, 1);
                            triangles();
                            gl.colorMask(true, true, true, true);
                            gl.blendFunc(gl.ONE, gl.ONE);
                        }
                        gl.uniform1f(at.darken, 0);
                        triangles();
                        if (layer.solid)
                            sceneDepth.spoil();
                    }
                    gl.enable(gl.BLEND);
                    gl.depthMask(false);
                    gl.disable(gl.POLYGON_OFFSET_FILL);
                    gl.bindSampler(MASK_UNIT, null);
                    gl.frontFace(gl.CCW);
                    gl.disable(gl.CULL_FACE);
                    gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
                    gl.bindTexture(gl.TEXTURE_2D, null);
                }
                if (flights > 0) {
                    select(traffic.program);
                    traffic.draw(time, (kind) => fill * warpWeight(kind, warp, siege, flight), PLANE_COVER);
                }
                if (ribbons > 0) {
                    select(lines.program);
                    lines.draw((kind) => fill * warpWeight(kind, warp, siege, flight), PLANE_COVER);
                }
                if (flaring > 0) {
                    gl.activeTexture(gl.TEXTURE0 + DEPTH_UNIT);
                    gl.bindTexture(gl.TEXTURE_2D, sceneDepth.take().texture);
                    gl.disable(gl.DEPTH_TEST);
                    select(flare);
                    gl.bindVertexArray(flareArray);
                    let first = 0;
                    flareRuns.forEach((count, kind) => {
                        const weight = warpWeight(kind, warp, siege, flight);
                        if (count > 0 && weight > 0) {
                            if (first > 0)
                                flaresFrom(first);
                            gl.uniform1f(flareFill, fill * weight);
                            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
                            if (first > 0)
                                flaresFrom(0);
                        }
                        first += count;
                    });
                    gl.enable(gl.DEPTH_TEST);
                    gl.bindTexture(gl.TEXTURE_2D, null);
                }
                addingLight(gl, false);
            },
        };
    };
    return {
        ...batch(true),
        programs: [mesh, flare, glass, motion, twoColor, hazed, cubed, volumed, traffic.program, lines.program],
        setSun(towards) {
            gl.useProgram(glass.program);
            gl.uniform3fv(glass.uniform('keyDirection'), towards);
        },
        another: () => batch(false),
    };
}

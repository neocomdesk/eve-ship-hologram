import { screenShape } from "./screenShape.js";
import { heightSpan } from "./hull.js";
import { warpMix, warpSequence } from "./warpMix.js";
import { createFlatTexture, createLightBuffer, createPlainTexture, createProgram, createTexture, } from "./gl.js";
import { MAX_DECALS, packDecalBoxes } from "./decals.js";
import { MAX_ENGINES } from "./engines.js";
import { areaDraws, shownRuns } from "./areaDraws.js";
import { createBoosterLayer } from "./boosterLayer.js";
import { createEffectLayer } from "./effectLayer.js";
import { particleShedding } from "./fog.js";
import { createFogLayer } from "./fogLayer.js";
import { createEmitterLayer } from "./emitterLayer.js";
import { createGlowLayer } from "./glowLayer.js";
import { createLightLayer } from "./lightLayer.js";
import { createSpotlightLayer } from "./spotlightLayer.js";
import { lightHues, MAX_LIGHTS } from "./lights.js";
import { createPlaneLayer } from "./planeLayer.js";
import { createTurretLayer } from "./turretLayer.js";
import { packPointLights, placeRiderLamps } from "./pointLights.js";
import { recessShading, skinEffects, turretMaterials, } from "./skin.js";
import { dropFloatingPieces } from "./floatingPieces.js";
import { unpackMoves } from "./moves.js";
import { copyBones, lightSlots, liveness, loopTimes, MAX_LIGHT_BONES, placedVertices, posedReach, stillPose, } from "./pose.js";
import { createPatterns } from "./patterns.js";
import { withSiege } from "./siege.js";
import { unpackSpins } from "./spins.js";
import { isShift, overlayParts, STANCE_CLIPS, StanceDirector, unpackClips, WARP_CLIPS, } from "./stances.js";
const clipLayer = (names, kind) => ({
    names,
    entry: null,
    clips: null,
    director: null,
    kind,
});
function unpackLayer(layer, entry, moves, vertices, lights, riders) {
    layer.clips = unpackClips(entry, layer.names, moves, vertices, lights, riders);
    const lengths = layer.clips?.lengths;
    layer.director = lengths
        ? new StanceDirector(layer.director?.kind ?? layer.kind, (clip) => lengths.get(clip) ?? 0)
        : null;
}
import { finishShaders, gridShaders, hullShaders, engineShaders, copyShaders, lightShaders, nebulaShaders, shadowShaders, skinShaders, toneShaders, } from "./shaders.js";
const SHADOW_SIZE = 2048;
const TURRET_PAINT = -1;
const FOG_FADE_SECONDS = 1.2;
const KEY = (() => {
    const raw = [0.539, 0.539, 0.647];
    const length = Math.hypot(...raw);
    return raw.map((value) => value / length);
})();
const SHADOW_RIGHT = (() => {
    const raw = [KEY[2], 0, -KEY[0]];
    const length = Math.hypot(...raw);
    return raw.map((value) => value / length);
})();
const SHADOW_UP = [
    KEY[1] * SHADOW_RIGHT[2] - KEY[2] * SHADOW_RIGHT[1],
    KEY[2] * SHADOW_RIGHT[0] - KEY[0] * SHADOW_RIGHT[2],
    KEY[0] * SHADOW_RIGHT[1] - KEY[1] * SHADOW_RIGHT[0],
];
const PLAIN_SURFACE = [200, 0, 0, 0];
const OPEN_EVERYWHERE = [255, 255, 255, 255];
const PLAIN_DECAL_SURFACE = [128, 128, 102, 255];
const BEHIND = 0.15;
const CONE_LENGTH = 0.65;
const CONE_WIDTH = 0.6;
const GRID_CELL = 182;
const GRID_DEPTH = 0.91;
const BACKDROP_FADE_SECONDS = 0.35;
export function createScene(gl, { hull, whole, normalMaps, nebula, grid }) {
    const programs = {
        nebula: createProgram(gl, nebulaShaders),
        hull: createProgram(gl, hullShaders),
        grid: createProgram(gl, gridShaders),
        finish: createProgram(gl, finishShaders),
        skin: createProgram(gl, skinShaders),
        shadow: createProgram(gl, shadowShaders),
        engine: createProgram(gl, engineShaders),
        light: createProgram(gl, lightShaders),
        tone: createProgram(gl, toneShaders),
        copy: createProgram(gl, copyShaders),
    };
    const light = createLightBuffer(gl);
    const planes = createPlaneLayer(gl);
    const effects = createEffectLayer(gl, () => textures.nebula);
    const fog = createFogLayer(gl);
    const warpFog = createFogLayer(gl);
    const flames = createFogLayer(gl, true);
    const warpFlames = createFogLayer(gl, true);
    const emitters = createEmitterLayer(gl);
    const warpEmitters = createEmitterLayer(gl);
    let warpEmitted = false;
    let warpFogged = false;
    let warpFlamed = false;
    const boosters = createBoosterLayer(gl, hull);
    const shedding = particleShedding(FOG_FADE_SECONDS, {
        emitters() {
            emitters.clear();
            warpEmitters.clear();
        },
        fog() {
            fog.clear();
            warpFog.clear();
            flames.clear();
            warpFlames.clear();
        },
    });
    let lite = false;
    const glows = createGlowLayer(gl, hull);
    const lights = createLightLayer(gl, programs.light);
    const spotlights = createSpotlightLayer(gl);
    const turrets = createTurretLayer(gl, programs.skin, programs.shadow);
    const opaques = createTurretLayer(gl, programs.skin, programs.shadow);
    let backdrop = { sky: null, clear: false };
    let backdropBefore = null;
    let backdropFadeStart = null;
    const dropSky = (old) => {
        if (old?.sky)
            gl.deleteTexture(old.sky);
    };
    const textures = {
        nebula: createTexture(gl, nebula),
        normalMaps: normalMaps.map((image) => createTexture(gl, [image])),
        grid: createTexture(gl, [grid]),
    };
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, hull.vertexData, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, hull.indices, gl.STATIC_DRAW);
    [3, 3, 2].forEach((size, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, i * 12);
    });
    const lowest = (hull.origin[1] - hull.centre[1]) / hull.size;
    const cell = GRID_CELL / hull.size;
    gl.useProgram(programs.hull.program);
    gl.uniform3fv(programs.hull.uniform('centre'), hull.centre);
    gl.uniform1f(programs.hull.uniform('size'), hull.size);
    gl.useProgram(programs.skin.program);
    gl.uniform3fv(programs.skin.uniform('centre'), hull.centre);
    gl.uniform1f(programs.skin.uniform('size'), hull.size);
    gl.uniform1i(programs.skin.uniform('normalMap'), 0);
    gl.uniform1i(programs.skin.uniform('skin'), 2);
    gl.uniform1i(programs.skin.uniform('nebula'), 3);
    gl.uniform1i(programs.skin.uniform('shadowMap'), 4);
    gl.uniform1i(programs.skin.uniform('decals'), 5);
    gl.uniform1i(programs.skin.uniform('decalSurfaces'), 10);
    const decalBuffer = gl.createBuffer();
    const decalBlock = gl.getUniformBlockIndex(programs.skin.program, 'DecalBoxes');
    gl.uniformBlockBinding(programs.skin.program, decalBlock, 0);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, decalBuffer);
    gl.bufferData(gl.UNIFORM_BUFFER, packDecalBoxes([]), gl.STATIC_DRAW);
    const pointBuffer = gl.createBuffer();
    const pointBlock = gl.getUniformBlockIndex(programs.skin.program, 'PointLights');
    gl.uniformBlockBinding(programs.skin.program, pointBlock, 1);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, pointBuffer);
    gl.bufferData(gl.UNIFORM_BUFFER, packPointLights(null).block, gl.STATIC_DRAW);
    gl.uniform1i(programs.skin.uniform('surface'), 6);
    gl.uniform1i(programs.skin.uniform('occlusionMap'), 7);
    gl.uniform3fv(programs.skin.uniform('shadowRight'), SHADOW_RIGHT);
    gl.uniform3fv(programs.skin.uniform('shadowUp'), SHADOW_UP);
    for (const followed of [
        programs.light,
        programs.engine,
        ...spotlights.programs,
        ...planes.programs,
        ...effects.programs,
    ]) {
        gl.useProgram(followed.program);
        gl.uniform3fv(followed.uniform('centre'), hull.centre);
        gl.uniform1f(followed.uniform('size'), hull.size);
    }
    gl.useProgram(programs.shadow.program);
    gl.uniform3fv(programs.shadow.uniform('centre'), hull.centre);
    gl.uniform1f(programs.shadow.uniform('size'), hull.size);
    gl.uniform3fv(programs.shadow.uniform('shadowRight'), SHADOW_RIGHT);
    gl.uniform3fv(programs.shadow.uniform('shadowUp'), SHADOW_UP);
    gl.uniform3fv(programs.shadow.uniform('keyDirection'), KEY);
    const shadowTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const shadowFramebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTexture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let pieces = hull;
    let partTriangles = pieces.parts.map(({ triangles }) => triangles);
    let triangleCount = partTriangles.reduce((sum, triangles) => sum + triangles, 0);
    const showPieces = (next) => {
        if (next.indices !== pieces.indices)
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, next.indices, gl.STATIC_DRAW);
        pieces = next;
        partTriangles = pieces.parts.map(({ triangles }) => triangles);
        triangleCount = partTriangles.reduce((sum, triangles) => sum + triangles, 0);
    };
    const posedBy = (spun) => ({
        program: spun.program,
        turns: spun.uniform('boneTurns'),
        shifts: spun.uniform('boneShifts'),
    });
    const spinPrograms = [
        programs.hull,
        programs.skin,
        programs.shadow,
        glows.program,
        ...planes.programs,
        ...effects.programs,
    ].map(posedBy);
    const riderPrograms = [
        programs.light,
        programs.engine,
        ...boosters.programs,
        ...spotlights.programs,
    ].map(posedBy);
    const lightPose = stillPose(MAX_LIGHT_BONES);
    let lightBones = new Uint8Array(0);
    const setReach = (reach) => {
        gl.useProgram(programs.shadow.program);
        gl.uniform1f(programs.shadow.uniform('reach'), reach);
        gl.useProgram(programs.skin.program);
        gl.uniform1f(programs.skin.uniform('shadowReach'), reach);
    };
    setReach(hull.radius / hull.size);
    const boneBuffer = gl.createBuffer();
    let spins = null;
    let live = liveness(false, null);
    let follows = new Uint8Array(0);
    let posedFrom = null;
    let lastIdle = null;
    const stanceLayer = clipLayer(STANCE_CLIPS, 'defense');
    const warpLayer = clipLayer(WARP_CLIPS, 'rest');
    const siegeLayer = clipLayer(WARP_CLIPS, 'rest');
    const layers = [stanceLayer, warpLayer, siegeLayer];
    const siegeLoops = () => siegeLayer.clips?.clips.get(siegeLayer.director?.kind ?? '')?.moving ?? false;
    let clipsPending = false;
    let turretsPending = false;
    const layersMoving = (seconds) => {
        let moving = false;
        for (let i = 0; i < layers.length; i++)
            moving = (layers[i].director?.moving(seconds) ?? false) || moving;
        return moving;
    };
    let riderStart = { cones: 0, engines: 0 };
    let engineLooks = [];
    const warping = warpSequence();
    let warpEnds = 0;
    let coneLooks = [];
    const lookRiders = () => {
        engineLooks = engines.flatMap((_, i) => [0, 0, follows[riderStart.engines + i] ?? 0, 0]);
        coneLooks = cones.flatMap(([, , , , width, intensity], i) => [
            width * CONE_WIDTH,
            intensity,
            follows[riderStart.cones + i] ?? 0,
            0,
        ]);
        boosters.place((engine) => (engine < 0 ? 0 : (follows[riderStart.engines + engine] ?? 0)));
        spotlights.follow((cone) => follows[riderStart.cones + cone] ?? 0);
    };
    const placeLamps = (posed) => {
        for (const worn of [look, before]) {
            if (worn === null || worn.points.riders.length === 0)
                continue;
            const { spots, aims } = worn.points;
            placeRiderLamps(worn.points, posed, hull.centre, hull.size);
            gl.bindBuffer(gl.UNIFORM_BUFFER, worn.pointBuffer);
            gl.bufferSubData(gl.UNIFORM_BUFFER, 0, spots);
            gl.bufferSubData(gl.UNIFORM_BUFFER, aims.byteOffset, aims);
        }
    };
    const poseSpins = (posed, seconds, now = seconds) => {
        posed.pose(seconds);
        for (let i = 0; i < layers.length; i++) {
            const { clips, director } = layers[i];
            if (clips === null || director === null)
                continue;
            const frame = director.frame(now ?? time);
            const clip = clips.clips.get(frame.clip);
            if (!clip)
                continue;
            clip.pose(isShift(frame.clip) ? frame.seconds : seconds);
            overlayParts(posed, clip, clips.parts, clips.riders);
        }
        for (let i = 0; i < spinPrograms.length; i++) {
            const spun = spinPrograms[i];
            gl.useProgram(spun.program);
            gl.uniform4fv(spun.turns, posed.turns);
            gl.uniform3fv(spun.shifts, posed.shifts);
        }
        placeLamps(posed);
        copyBones(posed, lightBones, lightPose);
        for (const rider of riderPrograms) {
            gl.useProgram(rider.program);
            gl.uniform4fv(rider.turns, lightPose.turns);
            gl.uniform3fv(rider.shifts, lightPose.shifts);
        }
    };
    const renderShadow = () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
        gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(programs.shadow.program);
        gl.drawElements(gl.TRIANGLES, triangleCount * 3, gl.UNSIGNED_INT, 0);
        turrets.shadow();
        opaques.shadow();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    gl.useProgram(programs.grid.program);
    gl.uniform1f(programs.grid.uniform('height'), Math.min(-Math.max(GRID_DEPTH, cell / 2), lowest));
    gl.uniform1f(programs.grid.uniform('cell'), cell);
    gl.useProgram(programs.finish.program);
    gl.uniform1i(programs.finish.uniform('mean'), 1);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthFunc(gl.LEQUAL);
    const drawHull = (strength) => {
        gl.uniform1f(programs.hull.uniform('strength'), strength);
        let first = 0;
        partTriangles.forEach((triangles, i) => {
            gl.bindTexture(gl.TEXTURE_2D, textures.normalMaps[i]);
            gl.drawElements(gl.TRIANGLES, triangles * 3, gl.UNSIGNED_INT, first * 12);
            first += triangles;
        });
    };
    const plainSurface = createPlainTexture(gl, PLAIN_SURFACE);
    const openEverywhere = createPlainTexture(gl, OPEN_EVERYWHERE);
    const plainDecalSurface = createPlainTexture(gl, PLAIN_DECAL_SURFACE);
    const uniformBuffer = (data) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
        gl.bufferData(gl.UNIFORM_BUFFER, data, gl.STATIC_DRAW);
        return buffer;
    };
    const wornLook = (skin) => {
        const tallest = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        const shading = recessShading(skin.occlusion, hull.vertices, tallest);
        const decals = skin.decals && skin.decals.items.length <= MAX_DECALS && skin.decals.atlas.height <= tallest
            ? skin.decals
            : null;
        const points = packPointLights(skin.pointLights, skin.pointCones, skin.spotLights, skin.riderLamps);
        const pattern = createPatterns(gl, programs.skin, openEverywhere);
        pattern.set(skin.pattern);
        return {
            sets: skin.sets.map((image) => (image ? createTexture(gl, [image]) : null)),
            normals: skin.normals.map((image) => (image ? createTexture(gl, [image]) : null)),
            surfaces: skin.surfaces.map((image) => (image ? createTexture(gl, [image]) : null)),
            colors: skin.colors,
            paints: new Map(),
            decals: decals ? createFlatTexture(gl, decals.atlas) : null,
            decalSurface: decals?.surface ? createFlatTexture(gl, decals.surface) : null,
            decalCount: decals?.items.length ?? 0,
            decalBuffer: uniformBuffer(packDecalBoxes(decals?.items ?? [], decals?.repeats)),
            occlusion: shading ? createFlatTexture(gl, shading) : null,
            pattern,
            pointCount: points.count,
            pointBuffer: uniformBuffer(points.block),
            points,
        };
    };
    const dropLook = (worn) => {
        if (worn === null)
            return;
        for (const texture of [
            ...worn.sets,
            ...worn.normals,
            ...worn.surfaces,
            worn.decals,
            worn.decalSurface,
            worn.occlusion,
        ])
            gl.deleteTexture(texture);
        gl.deleteBuffer(worn.decalBuffer);
        gl.deleteBuffer(worn.pointBuffer);
        worn.pattern.set([]);
    };
    let look = null;
    let before = null;
    let colors = null;
    let layerColors = null;
    let draws = areaDraws(partTriangles, null);
    let glowRuns = [];
    let fill = 0;
    let sweep = 1;
    let dip = 1;
    let time = 0;
    let glowClock = 0;
    let engines = [];
    let cones = [];
    let space = 0;
    const drawLight = ({ program }) => {
        gl.useProgram(program);
        gl.bindTexture(gl.TEXTURE_2D, light.texture);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindTexture(gl.TEXTURE_2D, null);
    };
    let transition = 'blocks';
    const tall = heightSpan(hull);
    const around = [-hull.radius / hull.size, hull.radius / hull.size];
    const drawPaint = (select, worn, old) => {
        const { colors: hullPaint, paints, pattern } = worn;
        if (fill < 1 || sweep < 1)
            gl.enable(gl.CULL_FACE);
        select(programs.skin);
        let painted = -1;
        const paint = (type) => {
            if (type === painted)
                return;
            painted = type;
            pattern.patterned(type !== TURRET_PAINT);
            const { materials, glow } = type === TURRET_PAINT
                ? { ...hullPaint, materials: turretMaterials(hullPaint) }
                : (hullPaint.areas?.[type] ?? hullPaint);
            const sent = paints.get(type) ?? {
                diffuse: materials.flatMap((material) => material.diffuse),
                fresnel: materials.flatMap((material) => material.fresnel),
                dust: materials.flatMap((material) => material.dust),
                gloss: materials.map((material) => material.gloss),
                glow,
            };
            paints.set(type, sent);
            gl.uniform3fv(programs.skin.uniform('slotDiffuse'), sent.diffuse);
            gl.uniform3fv(programs.skin.uniform('slotFresnel'), sent.fresnel);
            gl.uniform3fv(programs.skin.uniform('slotDust'), sent.dust);
            gl.uniform1fv(programs.skin.uniform('slotGloss'), sent.gloss);
            gl.uniform3fv(programs.skin.uniform('glowColor'), sent.glow);
        };
        gl.uniform1f(programs.skin.uniform('fill'), sweep < 1 ? sweep : fill);
        gl.uniform1f(programs.skin.uniform('before'), old ? 1 : 0);
        const clean = transition === 'line' && before !== null;
        gl.uniform2fv(programs.skin.uniform('span'), clean ? tall : around);
        gl.uniform1f(programs.skin.uniform('grain'), clean ? 0 : 1);
        gl.uniform1f(programs.skin.uniform('time'), time);
        gl.uniform1f(programs.skin.uniform('warp'), warping.body(time));
        gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, worn.decalBuffer);
        gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, worn.pointBuffer);
        gl.uniform1i(programs.skin.uniform('pointCount'), worn.pointCount);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, worn.decals);
        gl.activeTexture(gl.TEXTURE10);
        gl.bindTexture(gl.TEXTURE_2D, worn.decalSurface ?? plainDecalSurface);
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D, worn.occlusion ?? openEverywhere);
        gl.uniform1i(programs.skin.uniform('decalCount'), worn.decalCount);
        pattern.bind();
        gl.activeTexture(gl.TEXTURE0);
        draws.forEach((ranges, i) => {
            const texture = worn.sets[i];
            if (texture) {
                gl.activeTexture(gl.TEXTURE2);
                gl.bindTexture(gl.TEXTURE_2D, texture);
                gl.activeTexture(gl.TEXTURE6);
                gl.bindTexture(gl.TEXTURE_2D, worn.surfaces[i] ?? plainSurface);
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, worn.normals[i] ?? textures.normalMaps[i]);
                for (const { type, first, count } of ranges) {
                    paint(type);
                    gl.drawElements(gl.TRIANGLES, count * 3, gl.UNSIGNED_INT, first * 12);
                }
            }
        });
        if (turrets.count > 0 || opaques.count > 0) {
            paint(TURRET_PAINT);
            turrets.draw();
            opaques.draw();
        }
        gl.disable(gl.CULL_FACE);
    };
    const drawGlows = (select) => {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        gl.depthMask(false);
        boosters.draw(select, live.animating ? time : 0, fill * fill, warping.engines(time));
        if (engines.length > 0 && !boosters.shown) {
            select(programs.engine);
            gl.uniform4fv(programs.engine.uniform('engines'), engines.flat());
            gl.uniform4fv(programs.engine.uniform('cones'), engineLooks);
            gl.uniform1f(programs.engine.uniform('time'), time);
            gl.uniform1f(programs.engine.uniform('fill'), fill * fill);
            gl.uniform1f(programs.engine.uniform('mode'), 1);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, engines.length);
        }
        if (spotlights.count > 0)
            spotlights.draw(select, fill * fill * dip);
        else if (cones.length > 0) {
            select(programs.engine);
            gl.uniform4fv(programs.engine.uniform('engines'), cones.map(([x, y, z, length]) => [x, y, z, length * CONE_LENGTH]).flat());
            gl.uniform4fv(programs.engine.uniform('cones'), coneLooks);
            gl.uniform3fv(programs.engine.uniform('coneHues'), cones.flatMap(([, , , , , , tone]) => layerColors?.spotlight?.[tone] ?? [0.8, 0.9, 1]));
            gl.uniform1f(programs.engine.uniform('time'), time);
            gl.uniform1f(programs.engine.uniform('fill'), fill * fill * dip);
            gl.uniform1f(programs.engine.uniform('mode'), 2);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cones.length);
        }
        lights.draw(select, time, fill * fill * dip, warping.body(time));
        gl.depthMask(true);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.disable(gl.BLEND);
    };
    const drawSkin = (select) => {
        if (look === null || fill <= 0)
            return;
        light.bind();
        gl.enable(gl.DEPTH_TEST);
        drawPaint(select, look, false);
        if (before !== null)
            drawPaint(select, before, true);
        const scroll = live.animating ? time : 0;
        const warped = warping.body(time);
        const shown = fill * fill * dip;
        effects.draw(select, scroll, shown, warped, true);
        glows.draw(select, live.animating ? glowClock : 0, shown, glowRuns, warped);
        planes.draw(select, scroll, shown, !live.animating);
        effects.draw(select, scroll, shown, warped);
        const left = shedding.left(time);
        const fogFill = fill * fill * left.fog;
        const emitterFill = fill * fill * left.emitters;
        const fogMix = warpMix(warped, warpFogged);
        if (fogMix.rest > 0)
            fog.draw(select, scroll, fogFill * fogMix.rest);
        if (fogMix.inWarp > 0)
            warpFog.draw(select, scroll, fogFill * fogMix.inWarp);
        const flameMix = warpMix(warped, warpFlamed);
        if (flameMix.rest > 0)
            flames.draw(select, scroll, fogFill * flameMix.rest);
        if (flameMix.inWarp > 0)
            warpFlames.draw(select, scroll, fogFill * flameMix.inWarp);
        const emitterMix = warpMix(warped, warpEmitted);
        if (emitterMix.rest > 0)
            emitters.draw(select, scroll, emitterFill * emitterMix.rest, lite);
        if (emitterMix.inWarp > 0)
            warpEmitters.draw(select, scroll, emitterFill * emitterMix.inWarp, lite);
        light.resolve();
        gl.disable(gl.DEPTH_TEST);
        drawLight(programs.tone);
        gl.enable(gl.DEPTH_TEST);
        drawGlows(select);
        gl.disable(gl.DEPTH_TEST);
        light.resolve();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        drawLight(programs.copy);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.disable(gl.BLEND);
    };
    let padding = 0;
    const draw = ({ position, view }, seconds = 0) => {
        glowClock += Math.max(0, seconds - time) * (1 - warping.body(seconds));
        time = seconds;
        const shifting = layersMoving(seconds);
        const turretsShifting = turrets.moving(seconds);
        turrets.pose(seconds, live.animating ? seconds : null);
        const looping = live.posing || (live.animating && siegeLoops());
        const hullPosed = spins !== null && (looping || shifting || clipsPending);
        if (hullPosed && spins !== null)
            poseSpins(spins, looping ? seconds : null, seconds);
        if (colors !== null && (hullPosed || turretsShifting || turretsPending))
            renderShadow();
        clipsPending = shifting;
        turretsPending = turretsShifting;
        const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
        const shape = screenShape(width, height, padding);
        const select = ({ program, uniform }) => {
            gl.useProgram(program);
            gl.uniform3fv(uniform('eye'), position);
            gl.uniformMatrix3fv(uniform('view'), false, view);
            gl.uniform2f(uniform('screenShape'), ...shape);
        };
        light.bind();
        gl.enable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(false);
        let backdropMix = 1;
        if (backdropBefore !== null) {
            backdropFadeStart ??= seconds;
            const raw = Math.min(1, (seconds - backdropFadeStart) / BACKDROP_FADE_SECONDS);
            backdropMix = raw * raw * (3 - 2 * raw);
        }
        const backdrops = backdropBefore === null
            ? [[backdrop, 1]]
            : [
                [backdropBefore, 1 - backdropMix],
                [backdrop, backdropMix],
            ];
        let backdropWeight = 0;
        for (const [shown, weight] of backdrops) {
            if (shown.clear || weight <= 0)
                continue;
            backdropWeight += weight;
            select(programs.nebula);
            gl.uniform1f(programs.nebula.uniform('space'), space);
            gl.uniform1f(programs.nebula.uniform('weight'), weight);
            gl.bindTexture(gl.TEXTURE_CUBE_MAP, shown.sky ?? textures.nebula);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
        }
        gl.enable(gl.CULL_FACE);
        if ((fill < 1 && before === null) || colors === null) {
            select(programs.hull);
            drawHull(BEHIND);
            gl.depthMask(true);
            drawHull(0);
            drawHull(1 - BEHIND);
        }
        gl.depthMask(true);
        gl.disable(gl.CULL_FACE);
        if (backdropWeight > 0) {
            select(programs.grid);
            gl.uniform1f(programs.grid.uniform('space'), space);
            gl.uniform1f(programs.grid.uniform('weight'), backdropWeight);
            gl.bindTexture(gl.TEXTURE_2D, textures.grid);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        light.measure();
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, light.mean);
        gl.activeTexture(gl.TEXTURE0);
        gl.useProgram(programs.finish.program);
        gl.uniform1f(programs.finish.uniform('clear'), 1 - backdropWeight);
        drawLight(programs.finish);
        drawSkin(select);
        if (backdropBefore !== null && backdropMix >= 1) {
            dropSky(backdropBefore);
            backdropBefore = null;
        }
    };
    const requestClip = (layer, kind, animate, starts, now = starts) => {
        layer.kind = kind;
        layer.director?.request(kind, starts, animate, now);
        clipsPending = true;
    };
    const moveToWarp = (kind, animate, seconds, after = 0) => {
        const shift = kind === 'warp' ? 'rest>warp' : 'warp>rest';
        const length = warpLayer.clips?.lengths.get(shift);
        const starts = warping.set(kind === 'warp', animate, length, seconds + after);
        if (kind === 'rest')
            warpEnds = starts;
        requestClip(warpLayer, kind, animate, starts, seconds);
        turrets.setWarp(kind, animate, starts, seconds);
        turretsPending = true;
    };
    const siegeLeavesWarp = () => siegeLayer.clips !== null && warpLayer.kind === 'warp';
    const settlesAt = (layer, seconds, otherwise = seconds) => layer.director?.settlesAt(seconds) ?? Math.max(seconds, otherwise);
    const setPose = (idle) => {
        lastIdle = idle;
        const lit = Math.min(idle.lights.length, MAX_LIGHTS);
        if (posedFrom?.moves === idle.moves &&
            posedFrom.spins === idle.spins &&
            posedFrom.lights === lit &&
            posedFrom.stances === stanceLayer.entry &&
            posedFrom.warps === warpLayer.entry &&
            posedFrom.siege === siegeLayer.entry) {
            if (spins !== null)
                poseSpins(spins, null);
            return posedFrom.reach;
        }
        const riders = { cones: idle.cones.length, engines: idle.engines.length };
        riderStart = { cones: lit, engines: lit + riders.cones };
        const entry = siegeLayer.entry;
        const found = entry ? withSiege(idle, warpLayer.entry, entry) : null;
        const grown = found?.fits && unpackMoves(found.pose.moves, hull.vertices, lit, riders);
        const posed = grown && found ? found : { pose: idle, warps: warpLayer.entry };
        const moves = grown || unpackMoves(idle.moves, hull.vertices, lit, riders);
        spins = moves ?? unpackSpins(idle.spins, hull.vertices, lit);
        const entries = [stanceLayer.entry, posed.warps, grown ? entry : null];
        layers.forEach((layer, i) => unpackLayer(layer, entries[i], posed.pose.moves, hull.vertices, lit, riders));
        const clipTimes = layers.flatMap(({ clips }) => [...(clips?.clips ?? [])].map(([clip, posed]) => [posed, isShift(clip) ? (clips?.lengths.get(clip) ?? 0) / 2 : null]));
        const placings = moves
            ? [...loopTimes(moves).map((seconds) => [moves, seconds]), ...clipTimes].map(([posed, seconds]) => {
                posed.pose(seconds);
                return placedVertices(posed, whole.vertexData, 8);
            })
            : null;
        showPieces(placings ? dropFloatingPieces(whole, placings) : hull);
        const reach = Math.max(hull.radius, placings ? posedReach(placings, 8, hull.centre) : 0) / hull.size;
        setReach(reach);
        if (spins === null) {
            follows = new Uint8Array(0);
            lightBones = follows;
            gl.disableVertexAttribArray(3);
        }
        else {
            const followed = lightSlots(spins.lights);
            lightBones = followed.bones;
            follows = followed.slots;
            gl.bindBuffer(gl.ARRAY_BUFFER, boneBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, spins.bones, gl.STATIC_DRAW);
            gl.enableVertexAttribArray(3);
            gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, false, 1, 0);
            poseSpins(spins, null);
        }
        if (siegeLayer.kind === 'warp' && siegeLeavesWarp())
            moveToWarp('rest', false, time);
        posedFrom = {
            moves: idle.moves,
            spins: idle.spins,
            lights: lit,
            stances: stanceLayer.entry,
            warps: warpLayer.entry,
            siege: siegeLayer.entry,
            reach,
        };
        lookRiders();
        return reach;
    };
    const setClips = (layer, entry) => {
        layer.entry = entry;
        if (lastIdle === null)
            return null;
        const reach = setPose(lastIdle);
        if (colors !== null)
            renderShadow();
        return reach;
    };
    return {
        draw,
        setPose,
        setSiegeEntry: (entry) => setClips(siegeLayer, entry),
        setSiege(on, animate, seconds) {
            let starts = seconds;
            if (on && siegeLayer.clips) {
                if (siegeLeavesWarp())
                    moveToWarp('rest', animate, seconds);
                if (animate)
                    starts = settlesAt(warpLayer, seconds, warpEnds);
            }
            requestClip(siegeLayer, on ? 'warp' : 'rest', animate, starts, seconds);
        },
        setStances: (entry) => setClips(stanceLayer, entry),
        setWarps: (entry) => setClips(warpLayer, entry),
        setStance: (kind, animate, seconds) => requestClip(stanceLayer, kind, animate, seconds),
        setWarp: (kind, animate, seconds) => {
            let after = 0;
            if (kind === 'warp') {
                if (siegeLayer.kind === 'warp')
                    requestClip(siegeLayer, 'rest', animate, seconds);
                if (animate)
                    after = settlesAt(siegeLayer, seconds) - seconds;
            }
            moveToWarp(kind, animate, seconds, after);
        },
        shifting(seconds) {
            return (backdropBefore !== null ||
                clipsPending ||
                turretsPending ||
                layersMoving(seconds) ||
                turrets.moving(seconds) ||
                warping.moving(seconds));
        },
        setSkin(skin, turns, keep = false) {
            if (keep) {
                dropLook(before);
                before = look;
            }
            else
                dropLook(look);
            look = wornLook(skin);
            colors = skin.colors;
            const reach = setPose(skin);
            live = liveness(turns, spins);
            draws = areaDraws(partTriangles, skin.areaRuns, pieces.source);
            glowRuns = shownRuns(draws, look.sets.map((texture) => texture !== null));
            renderShadow();
            return reach;
        },
        setLayers(skin) {
            layerColors = skin.colors;
            engines = skin.engines.slice(0, MAX_ENGINES);
            boosters.set(skin.boosters);
            cones = skin.cones.slice(0, 8);
            lights.set(skin.lights, lightHues(skin.lights, skin.colors.lightColors, skin.lightTones));
            spotlights.set(skin.spotlights);
            lookRiders();
            lights.follow(follows);
            planes.set(skin.planes, skin.planeTints);
            glows.set(skin.glows, skin.glowTints);
            effects.set(skinEffects(skin));
            fog.set({ draws: skin.fog, masks: [] });
            warpFog.set({ draws: skin.warpFog ?? [], masks: [] });
            warpFogged = skin.warpFog !== null;
            flames.set(skin.flames);
            warpFlames.set(skin.warpFlames ?? { draws: [], masks: [] });
            warpFlamed = skin.warpFlames !== null;
            emitters.set(skin.emitters);
            warpEmitters.set(skin.warpEmitters ?? { ...skin.emitters, emitters: [] });
            warpEmitted = skin.warpEmitters !== null;
            shedding.reset([skin.emitters, skin.warpEmitters].some((set) => !!set && set.emitters.length > 0), [
                skin.flames,
                skin.warpFlames,
                { draws: skin.fog, masks: [] },
                { draws: skin.warpFog ?? [], masks: [] },
            ].some((set) => set !== null && set.draws.length + set.masks.length > 0));
        },
        setTransition(style) {
            transition = style;
        },
        setPadding(value) {
            padding = value;
        },
        setSweep(value, layers = 1) {
            sweep = value;
            dip = layers;
            if (value >= 1) {
                dropLook(before);
                before = null;
            }
        },
        setTurrets(placed) {
            turrets.set(placed);
            turrets.pose(time, null);
            if (colors !== null)
                renderShadow();
        },
        setOpaques(placed) {
            opaques.set(placed);
            if (colors !== null)
                renderShadow();
        },
        setAlive(alive) {
            live = liveness(alive, spins);
        },
        setBackground(faces, clear, fade) {
            const next = { sky: faces && createTexture(gl, faces), clear };
            gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
            dropSky(backdropBefore);
            if (fade) {
                backdropBefore = backdrop;
                backdropFadeStart = null;
            }
            else {
                dropSky(backdrop);
                backdropBefore = null;
            }
            backdrop = next;
        },
        setFill(value) {
            fill = value;
            const spaced = Math.min(1, Math.max(0, (value - 0.35) / 0.65));
            space = spaced * spaced * (3 - 2 * spaced);
        },
        get skinned() {
            return colors !== null;
        },
        setLite(on) {
            lite = on;
        },
        get foggy() {
            return shedding.any;
        },
        dropFog() {
            shedding.shed(time);
        },
    };
}

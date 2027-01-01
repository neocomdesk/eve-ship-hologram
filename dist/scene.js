import { ramp, warpMix, warpRampLength, warpSequence } from "./warpMix.js";
import { createFlatTexture, createPlainTexture, createProgram, createTexture, depthCopy, } from "./gl.js";
import { MAX_DECALS, packDecalBoxes } from "./decals.js";
import { MAX_ENGINES } from "./engines.js";
import { areaDraws, groupedDraws, shownRuns } from "./areaDraws.js";
import { PLAIN_LOOK } from "./areaLooks.js";
import { createModuleLayer } from "./moduleLayer.js";
import { createHazeLayer } from "./hazeLayer.js";
import { createBoosterLayer } from "./boosterLayer.js";
import { boosterLamps } from "./boosters.js";
import { createMirrorSky, lobeShaders, mixShaders, skyLightShaders } from "./mirrorSky.js";
import { createDistortionLayer } from "./distortionLayer.js";
import { distortionShaders, warpedShaders } from "./distortionShaders.js";
import { createEffectLayer } from "./effectLayer.js";
import { particleShedding } from "./fog.js";
import { createFogLayer } from "./fogLayer.js";
import { createEmitterLayer } from "./emitterLayer.js";
import { createGlowLayer } from "./glowLayer.js";
import { createLightLayer } from "./lightLayer.js";
import { createSpotlightLayer } from "./spotlightLayer.js";
import { lightHues, LITE_LIGHTS, MAX_LIGHTS } from "./lights.js";
import { createBannerLayer } from "./bannerLayer.js";
import { bannerShaders } from "./bannerShaders.js";
import { createPlaneLayer } from "./planeLayer.js";
import { createArsenal } from "./arsenal.js";
import { createCloak } from "./cloak.js";
import { createCloakLayer } from "./cloakLayer.js";
import { createTurretLayer } from "./turretLayer.js";
import { addGlows, ENGINE_LAMP, MOST_ENGINE_GAIN, LIGHT_FLOATS, packPointLights, placeRiderLamps, pointLightFade, } from "./pointLights.js";
import { createLightTable, gridOver } from "./lightTable.js";
import { recessShading, skinEffects, turretMaterials, } from "./skin.js";
import { hullBox } from "./hull.js";
import { dropFloatingPieces } from "./floatingPieces.js";
import { unpackMoves } from "./moves.js";
import { copyBones, lightSlots, liveness, loopTimes, MAX_LIGHT_BONES, placedVertices, posedReach, stillPose, } from "./pose.js";
import { createPatterns } from "./patterns.js";
import { withSiege } from "./siege.js";
import { unpackSpins } from "./spins.js";
import { dirtLevel } from "./dirt.js";
import { sunAxes } from "./sun.js";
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
import { BOOSTER_ALWAYS_ON, engineShaders, lightShaders, shadowShaders, skinShaders, toneShaders, planeShaders, effectShaders, flareShaders, glassShaders, fogShaders, maskShaders, glowShaders, spotlightConeShaders, spotlightGlowShaders, boosterSpriteShaders, boosterFlameShaders, closeFlameShaders, } from "./shaders.js";
import { emitterShaders } from "./emitterShaders.js";
const SHADOW_SIZE = 2048;
const TURRET_PAINT = -1;
const DARK_HULL = 4;
const FINISH_UNIT = 13;
const FINISH_MAPS = 3;
const SAILED = 1;
const DETAILED = 2;
const FOG_FADE_SECONDS = 1.2;
const THROTTLE_SECONDS = 2;
const BURST_SECONDS = 10;
const LONGEST_STEP = 0.1;
const GUN_SHADOW_SECONDS = 0.1;
const CHILDREN_SHOWN = 0.5;
const engineGain = (throttle) => 1 + throttle * (MOST_ENGINE_GAIN - 1);
const PLAIN_SURFACE = [200, 0, 0, 0];
const OPEN_EVERYWHERE = [255, 255, 255, 255];
const PLAIN_DECAL_SURFACE = [128, 128, 102, 255];
const PLAIN_NOISE = [128, 128, 128, 128];
const WHITE_HEAT = 2;
const WHITE = [1, 1, 1];
const DUST_UNIT = 11;
const HEAT_UNIT = 12;
const LIGHT_UNIT = 1;
const CONE_LENGTH = 0.65;
const CONE_WIDTH = 0.6;
export const SCENE_SHADERS = [
    skinShaders,
    shadowShaders,
    engineShaders,
    lightShaders,
    toneShaders,
    planeShaders,
    bannerShaders,
    effectShaders,
    flareShaders,
    glassShaders,
    distortionShaders,
    warpedShaders,
    fogShaders,
    maskShaders,
    glowShaders,
    spotlightConeShaders,
    spotlightGlowShaders,
    boosterSpriteShaders,
    boosterFlameShaders,
    closeFlameShaders,
    emitterShaders,
    skyLightShaders,
    lobeShaders,
    mixShaders,
];
export function createScene(gl, { hull, whole }, ghost) {
    const sceneDepth = depthCopy(gl);
    const programs = {
        skin: createProgram(gl, skinShaders),
        shadow: createProgram(gl, shadowShaders),
        engine: createProgram(gl, engineShaders),
        light: createProgram(gl, lightShaders),
        tone: createProgram(gl, toneShaders),
    };
    const { light, textures, drawLight } = ghost;
    const planes = createPlaneLayer(gl);
    const banners = createBannerLayer(gl);
    const haze = createHazeLayer(gl);
    const mirrorSky = createMirrorSky(gl);
    const effects = createEffectLayer(gl, () => mirrorSky.texture);
    const distortion = createDistortionLayer(gl);
    const fog = createFogLayer(gl);
    const warpFog = createFogLayer(gl);
    const flames = createFogLayer(gl);
    const warpFlames = createFogLayer(gl);
    const emitters = createEmitterLayer(gl);
    const warpEmitters = createEmitterLayer(gl);
    const siegeFog = createFogLayer(gl);
    const siegeFlames = createFogLayer(gl);
    const siegeEmitters = createEmitterLayer(gl);
    const events = {
        siege: createEmitterLayer(gl, true),
        siegeExit: createEmitterLayer(gl, true),
        warpExit: createEmitterLayer(gl, true),
    };
    const sieging = ramp();
    let siegeLooks = { shows: false, fog: false, flames: false, emitters: false };
    let warpEmitted = false;
    let warpFogged = false;
    let warpFlamed = false;
    const boosters = createBoosterLayer(gl, hull);
    const shedding = particleShedding(FOG_FADE_SECONDS, {
        emitters() {
            emitters.clear();
            warpEmitters.clear();
            siegeEmitters.clear();
            for (const layer of Object.values(events))
                layer.clear();
        },
        fog() {
            fog.clear();
            warpFog.clear();
            flames.clear();
            warpFlames.clear();
            siegeFog.clear();
            siegeFlames.clear();
        },
    });
    let lite = false;
    let burstsEnd = 0;
    const glows = createGlowLayer(gl, hull);
    const lights = createLightLayer(gl, programs.light);
    const spotlights = createSpotlightLayer(gl);
    const turrets = createTurretLayer(gl, programs.skin, programs.shadow);
    const opaques = createTurretLayer(gl, programs.skin, programs.shadow);
    const arsenal = createArsenal(gl, hull, turrets, effects.another);
    const fitted = createModuleLayer(gl, effects.another, hull);
    const cloak = createCloak();
    const cloaked = createCloakLayer(gl, hull);
    let veil = cloak.veil();
    const throttle = ramp();
    let playing = 0;
    let glowing = false;
    let gunsAimed = false;
    let gunShadowAt = 0;
    gl.useProgram(programs.skin.program);
    gl.uniform3fv(programs.skin.uniform('centre'), hull.centre);
    gl.uniform1f(programs.skin.uniform('size'), hull.size);
    gl.uniform1i(programs.skin.uniform('normalMap'), 0);
    gl.uniform1i(programs.skin.uniform('skin'), 2);
    gl.uniform1i(programs.skin.uniform('mirrorSky'), 3);
    gl.uniform1i(programs.skin.uniform('shadowMap'), 4);
    gl.uniform1i(programs.skin.uniform('decals'), 5);
    gl.uniform1i(programs.skin.uniform('decalSurfaces'), 10);
    const decalBuffer = gl.createBuffer();
    const decalBlock = gl.getUniformBlockIndex(programs.skin.program, 'DecalBoxes');
    gl.uniformBlockBinding(programs.skin.program, decalBlock, 0);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, decalBuffer);
    gl.bufferData(gl.UNIFORM_BUFFER, packDecalBoxes([]), gl.STATIC_DRAW);
    const lightGrid = gridOver(hullBox(hull));
    gl.uniform1i(programs.skin.uniform('lightTable'), LIGHT_UNIT);
    gl.uniform3fv(programs.skin.uniform('gridLow'), lightGrid.low);
    gl.uniform3fv(programs.skin.uniform('gridScale'), lightGrid.scale);
    gl.uniform3iv(programs.skin.uniform('gridCells'), lightGrid.cells);
    gl.uniform1i(programs.skin.uniform('surface'), 6);
    gl.uniform1i(programs.skin.uniform('occlusionMap'), 7);
    gl.uniform1i(programs.skin.uniform('dustNoise'), DUST_UNIT);
    gl.uniform1i(programs.skin.uniform('heatNoise'), HEAT_UNIT);
    for (let i = 0; i < FINISH_MAPS; i++)
        gl.uniform1i(programs.skin.uniform(`finishMap${i}`), FINISH_UNIT + i);
    for (const followed of [
        programs.light,
        programs.engine,
        ...spotlights.programs,
        ...planes.programs,
        ...banners.programs,
        ...haze.programs,
        ...effects.programs,
        ...distortion.programs,
    ]) {
        gl.useProgram(followed.program);
        gl.uniform3fv(followed.uniform('centre'), hull.centre);
        gl.uniform1f(followed.uniform('size'), hull.size);
    }
    gl.useProgram(programs.shadow.program);
    gl.uniform3fv(programs.shadow.uniform('centre'), hull.centre);
    gl.uniform1f(programs.shadow.uniform('size'), hull.size);
    let shadowStale = false;
    const setSun = (sun) => {
        const { towards, right, up } = sunAxes(sun);
        for (const lit of [programs.skin, programs.shadow]) {
            gl.useProgram(lit.program);
            gl.uniform3fv(lit.uniform('keyDirection'), towards);
            gl.uniform3fv(lit.uniform('shadowRight'), right);
            gl.uniform3fv(lit.uniform('shadowUp'), up);
        }
        effects.setSun(towards);
        arsenal.setSun(towards);
        shadowStale = true;
    };
    setSun(null);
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
    const posedBy = (spun) => ({
        program: spun.program,
        turns: spun.uniform('boneTurns'),
        shifts: spun.uniform('boneShifts'),
    });
    const spinPrograms = [
        ghost.hull,
        programs.skin,
        programs.shadow,
        glows.program,
        ...planes.programs,
        ...banners.programs,
        ...haze.programs,
        ...effects.programs,
        ...distortion.programs,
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
    let lastPosed = null;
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
    const lightSiege = (worn, along) => {
        const { restPoints, siegePoints } = worn;
        if (siegePoints === null || worn.pointsAt === along)
            return;
        worn.pointsAt = along;
        worn.points =
            along <= 0
                ? restPoints
                : along >= 1
                    ? siegePoints
                    : (worn.siegeFade ??= pointLightFade(restPoints, siegePoints))(along);
        worn.pointCount = worn.points.count;
        if (lastPosed !== null)
            placeRiderLamps(worn.points, lastPosed, hull.centre, hull.size);
        worn.pointsStale = true;
    };
    const swayLights = (worn, seconds) => {
        if (worn.points.live?.apply(live.animating ? seconds : 0))
            worn.pointsStale = true;
    };
    const sendLights = (worn) => {
        if (!worn.pointsStale)
            return;
        worn.pointsStale = false;
        worn.pointTable.write(lightGrid, worn.points, worn.pointCount);
    };
    const placeLamps = (posed) => {
        lastPosed = posed;
        for (const worn of [look, before]) {
            if (worn === null || worn.points.riders.length === 0)
                continue;
            placeRiderLamps(worn.points, posed, hull.centre, hull.size);
            worn.pointsStale = true;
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
        shadowStale = false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
        gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(programs.shadow.program);
        gl.drawElements(gl.TRIANGLES, ghost.triangleCount * 3, gl.UNSIGNED_INT, 0);
        turrets.shadow();
        opaques.shadow();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    const plainSurface = createPlainTexture(gl, PLAIN_SURFACE);
    const openEverywhere = createPlainTexture(gl, OPEN_EVERYWHERE);
    const plainDecalSurface = createPlainTexture(gl, PLAIN_DECAL_SURFACE);
    const plainNoise = createPlainTexture(gl, PLAIN_NOISE);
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
        const { pointLights, pointCones, spotLights, riderLamps, planeLights, siege } = skin;
        const spotCones = { spots: skin.spotCones, riders: skin.riderLampCones };
        const engineLamps = skin.boosters ? boosterLamps(skin.boosters, hull.size, BOOSTER_ALWAYS_ON) : [];
        const inners = { ...skin.lightInners, riders: skin.riderLampInners };
        const packedWith = (extra, extraInners) => ({
            rest: packPointLights(pointLights, pointCones, spotLights, riderLamps, planeLights, extra, { ...inners, extra: extraInners }, spotCones, skin.lightWaves),
            siege: siege
                ? packPointLights(siege.pointLights ?? pointLights, siege.pointLights === undefined ? pointCones : siege.pointCones, siege.spotLights ?? spotLights, siege.riderLamps ?? riderLamps, planeLights, extra, {
                    points: (siege.pointLights === undefined ? inners : siege.lightInners)?.points,
                    spots: (siege.spotLights === undefined ? inners : siege.lightInners)?.spots,
                    planes: inners.planes,
                    riders: siege.riderLamps ? siege.riderLampInners : inners.riders,
                    extra: extraInners,
                }, {
                    spots: siege.spotLights === undefined ? spotCones.spots : siege.spotCones,
                    riders: siege.riderLamps ? siege.riderLampCones : spotCones.riders,
                }, siege.lightWaves)
                : null,
        });
        const engineInners = Array(engineLamps.length / LIGHT_FLOATS).fill(ENGINE_LAMP);
        const packed = ({ lights, inners: own }) => packedWith([...lights.flat(), ...engineLamps], [...own, ...engineInners]);
        const bannerLights = skin.banners ?? { lights: [], inners: [] };
        const { rest: points, siege: siegePoints } = packed(banners.lights(bannerLights));
        const pointTable = createLightTable(gl, LIGHT_UNIT);
        const pattern = createPatterns(gl, programs.skin, openEverywhere);
        pattern.set(skin.pattern, skin.design?.blend);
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
            dark: skin.design?.dark ?? null,
            looks: skin.areaLooks?.looks ?? [PLAIN_LOOK],
            dustNoise: skin.noise?.dust ? createTexture(gl, [skin.noise.dust]) : null,
            heatNoise: skin.noise?.heat ? createTexture(gl, [skin.noise.heat]) : null,
            finishes: (skin.finishes?.sets ?? []).map((set) => set && { ...set, maps: set.maps.map((map) => createTexture(gl, [map])) }),
            pointCount: points.count,
            pointTable,
            pointsStale: true,
            points,
            restPoints: points,
            siegePoints,
            siegeFade: null,
            pointsAt: 0,
            packed,
            bannerLights,
        };
    };
    const relight = (worn) => {
        const { rest, siege } = worn.packed(banners.lights(worn.bannerLights));
        worn.restPoints = rest;
        worn.siegePoints = siege;
        worn.siegeFade = null;
        worn.pointsAt = 0;
        worn.points = rest;
        worn.pointCount = worn.points.count;
        worn.pointsStale = true;
    };
    const dropLook = (worn) => {
        if (worn === null)
            return;
        for (const texture of [
            ...worn.sets,
            ...worn.normals,
            ...worn.surfaces,
            ...worn.finishes.flatMap((set) => set?.maps ?? []),
            worn.decals,
            worn.decalSurface,
            worn.occlusion,
            worn.dustNoise,
            worn.heatNoise,
        ])
            gl.deleteTexture(texture);
        gl.deleteBuffer(worn.decalBuffer);
        worn.pointTable.drop();
        worn.pattern.set([]);
    };
    let look = null;
    let before = null;
    let colors = null;
    let layerColors = null;
    let draws = areaDraws(ghost.partTriangles, null);
    let glowRuns = [];
    let fill = 0;
    let sweep = 1;
    let dip = 1;
    let time = 0;
    let glowClock = 0;
    let engines = [];
    let cones = [];
    let space = 0;
    let transition = 'blocks';
    const tall = ghost.heights;
    const around = [-hull.radius / hull.size, hull.radius / hull.size];
    const drawPaint = (select, worn, old) => {
        if (veil.hidden >= 1)
            return;
        const { colors: hullPaint, paints, pattern, dark } = worn;
        if (fill < 1 || sweep < 1)
            gl.enable(gl.CULL_FACE);
        select(programs.skin);
        let painted = '';
        const paint = (type, index = 0) => {
            const key = `${type}:${index}`;
            if (key === painted)
                return;
            painted = key;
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
            const { cut, paint: paintScale, heat, tone } = worn.looks[index] ?? PLAIN_LOOK;
            pattern.patterned(type !== TURRET_PAINT && !(cut && dark !== null));
            const flat = dark !== null && type === DARK_HULL ? dark / 3 : -1;
            gl.uniform1f(programs.skin.uniform('flatMaterial'), flat);
            const heatColour = heat && (tone === WHITE_HEAT ? WHITE : hullPaint.heat?.[tone]);
            gl.uniform3fv(programs.skin.uniform('glowColor'), heatColour || sent.glow);
            gl.uniform1f(programs.skin.uniform('cutout'), cut ? 1 : 0);
            gl.uniform1f(programs.skin.uniform('paintScale'), paintScale);
            gl.uniform1f(programs.skin.uniform('heated'), heat && heatColour ? 1 : 0);
            if (heat)
                gl.uniform3fv(programs.skin.uniform('heatData'), heat);
        };
        gl.uniform1f(programs.skin.uniform('fill'), sweep < 1 ? sweep : fill);
        gl.uniform1f(programs.skin.uniform('before'), old ? 1 : 0);
        const clean = transition === 'line' && before !== null;
        gl.uniform2fv(programs.skin.uniform('span'), clean ? tall : around);
        gl.uniform1f(programs.skin.uniform('grain'), clean ? 0 : 1);
        gl.uniform1f(programs.skin.uniform('time'), live.animating ? time : 0);
        gl.uniform1f(programs.skin.uniform('warp'), warping.body(time));
        gl.uniform1f(programs.skin.uniform('powered'), veil.lit);
        gl.uniform1f(programs.skin.uniform('engineGain'), engineGain(throttle.at(time)));
        gl.uniform4fv(programs.skin.uniform('veil'), [
            ...veil.centre.map((value, axis) => (value - hull.centre[axis]) / hull.size),
            (veil.reach / hull.size) ** 2,
        ]);
        gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, worn.decalBuffer);
        worn.pointTable.bind();
        gl.uniform1i(programs.skin.uniform('pointCount'), worn.pointCount);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, mirrorSky.texture);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, worn.decals);
        gl.activeTexture(gl.TEXTURE10);
        gl.bindTexture(gl.TEXTURE_2D, worn.decalSurface ?? plainDecalSurface);
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D, worn.occlusion ?? openEverywhere);
        gl.uniform1i(programs.skin.uniform('decalCount'), worn.decalCount);
        gl.activeTexture(gl.TEXTURE0 + DUST_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, worn.dustNoise ?? plainNoise);
        gl.activeTexture(gl.TEXTURE0 + HEAT_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, worn.heatNoise ?? plainNoise);
        pattern.bind();
        let finished = -1;
        const finish = (id) => {
            if (id === finished)
                return;
            finished = id;
            const set = worn.finishes[id - 1];
            const kind = set ? (set.sail ? SAILED : DETAILED) : 0;
            gl.uniform1i(programs.skin.uniform('finishKind'), kind);
            if (!set)
                return;
            const data = set.sail ? [[...set.sail, 0, 0]] : set.detail;
            gl.uniform4fv(programs.skin.uniform('finishData'), data.flat());
            if (kind === DETAILED) {
                gl.uniform4fv(programs.skin.uniform('detailSelector'), set.selector);
                gl.uniform3fv(programs.skin.uniform('detailAlbedo'), set.albedo);
                gl.uniform3fv(programs.skin.uniform('detailFresnel'), set.fresnel);
            }
            set.maps.forEach((map, i) => {
                gl.activeTexture(gl.TEXTURE0 + FINISH_UNIT + i);
                gl.bindTexture(gl.TEXTURE_2D, map);
            });
            gl.activeTexture(gl.TEXTURE0);
        };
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
                for (const { type, look: index, finish: id, first, count } of ranges) {
                    paint(type, index);
                    finish(id ?? 0);
                    gl.drawElements(gl.TRIANGLES, count * 3, gl.UNSIGNED_INT, first * 12);
                }
            }
        });
        if (turrets.count > 0 || opaques.count > 0) {
            paint(TURRET_PAINT);
            finish(0);
            turrets.draw();
            opaques.draw();
        }
        worn.pointTable.release();
        gl.disable(gl.CULL_FACE);
    };
    const childrenFill = () => (veil.lit > CHILDREN_SHOWN ? fill * fill : 0);
    const drawGlows = (select, eye) => {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        gl.depthMask(false);
        const run = childrenFill();
        const dimmed = fill * fill * dip * veil.lit;
        boosters.draw(select, live.animating ? time : 0, run, warping.engines(time), throttle.at(time));
        if (engines.length > 0 && !boosters.shown) {
            select(programs.engine);
            gl.uniform4fv(programs.engine.uniform('engines'), engines.flat());
            gl.uniform4fv(programs.engine.uniform('cones'), engineLooks);
            gl.uniform1f(programs.engine.uniform('time'), time);
            gl.uniform1f(programs.engine.uniform('fill'), run);
            gl.uniform1f(programs.engine.uniform('mode'), 1);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, engines.length);
        }
        if (spotlights.count > 0)
            spotlights.draw(select, dimmed);
        else if (cones.length > 0) {
            select(programs.engine);
            gl.uniform4fv(programs.engine.uniform('engines'), cones.map(([x, y, z, length]) => [x, y, z, length * CONE_LENGTH]).flat());
            gl.uniform4fv(programs.engine.uniform('cones'), coneLooks);
            gl.uniform3fv(programs.engine.uniform('coneHues'), cones.flatMap(([, , , , , , tone]) => layerColors?.spotlight?.[tone] ?? [0.8, 0.9, 1]));
            gl.uniform1f(programs.engine.uniform('time'), time);
            gl.uniform1f(programs.engine.uniform('fill'), dimmed);
            gl.uniform1f(programs.engine.uniform('mode'), 2);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cones.length);
        }
        const most = lite ? LITE_LIGHTS : MAX_LIGHTS;
        lights.draw(select, time, dimmed, warping.body(time), most);
        gl.depthMask(true);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.disable(gl.BLEND);
        arsenal.draw(select, eye.position, live.animating ? time : 0, fill * fill);
        fitted.draw(select, {
            time: live.animating ? time : 0,
            fill: fill * fill * veil.lit,
            away: warping.body(time),
            hull: glowRuns,
            posed: spins,
        });
    };
    const drawSkin = (select, eye) => {
        if (look === null || fill <= 0)
            return;
        light.bind();
        gl.enable(gl.DEPTH_TEST);
        drawPaint(select, look, false);
        if (before !== null)
            drawPaint(select, before, true);
        sceneDepth.spoil();
        const scroll = live.animating ? time : 0;
        const { look: hiding } = cloak;
        const veiled = { veil, time: scroll, fill: fill * fill, hull: glowRuns, posed: spins };
        if (hiding)
            cloaked.draw(select, hiding, veiled);
        const warped = warping.body(time);
        const shown = childrenFill() * dip;
        const attached = fill * fill * dip * veil.lit;
        const sieged = sieging.at(time);
        const flight = { speed: warping.lamps(time), colour: warping.colour(time) };
        effects.draw(select, scroll, shown, warped, true, sieged, flight);
        glows.draw(select, live.animating ? glowClock : 0, attached, glowRuns, warped);
        planes.draw(select, scroll, attached, !live.animating);
        banners.draw(select, scroll, attached);
        haze.draw(select, attached, Math.max(warping.engines(time), throttle.at(time)));
        effects.draw(select, scroll, shown, warped, false, sieged, flight);
        const left = shedding.left(time);
        const fogFill = childrenFill() * left.fog;
        const emitterFill = childrenFill() * left.emitters;
        const fogMix = warpMix(warped, warpFogged, sieged, siegeLooks.fog);
        if (fogMix.rest > 0)
            fog.draw(select, scroll, fogFill * fogMix.rest);
        if (fogMix.inWarp > 0)
            warpFog.draw(select, scroll, fogFill * fogMix.inWarp);
        if (fogMix.inSiege > 0)
            siegeFog.draw(select, scroll, fogFill * fogMix.inSiege);
        const flameMix = warpMix(warped, warpFlamed, sieged, siegeLooks.flames);
        if (flameMix.rest > 0)
            flames.draw(select, scroll, fogFill * flameMix.rest);
        if (flameMix.inWarp > 0)
            warpFlames.draw(select, scroll, fogFill * flameMix.inWarp);
        if (flameMix.inSiege > 0)
            siegeFlames.draw(select, scroll, fogFill * flameMix.inSiege);
        const emitterMix = warpMix(warped, warpEmitted, sieged, siegeLooks.emitters);
        if (emitterMix.rest > 0)
            emitters.draw(select, scroll, emitterFill * emitterMix.rest, lite);
        if (emitterMix.inWarp > 0)
            warpEmitters.draw(select, scroll, emitterFill * emitterMix.inWarp, lite);
        if (emitterMix.inSiege > 0)
            siegeEmitters.draw(select, scroll, emitterFill * emitterMix.inSiege, lite);
        if (live.animating) {
            const siegeHeld = siegeLayer.kind === 'warp' ? 1 : sieged;
            if (siegeHeld > 0)
                events.siege.draw(select, scroll, emitterFill * siegeHeld, lite);
            events.siegeExit.draw(select, scroll, emitterFill, lite);
            events.warpExit.draw(select, scroll, emitterFill, lite);
        }
        drawGlows(select, eye);
        const bent = hiding && veil.reach > 0 ? () => cloaked.bend(select, hiding, veiled) : null;
        const bends = !lite && distortion.gather(select, scroll, shown, warped, sieged, flight, bent);
        light.resolve();
        gl.disable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        drawLight(programs.tone);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.disable(gl.BLEND);
        if (bends)
            distortion.apply(gl.canvas.clientWidth);
    };
    const shineGuns = () => {
        const glows = arsenal.busy ? arsenal.glows() : [];
        if (glows.length === 0 && !glowing)
            return;
        glowing = glows.length > 0;
        for (const worn of [look, before]) {
            if (worn === null)
                continue;
            worn.pointCount = addGlows(worn.points, glows);
            worn.pointsStale = true;
        }
    };
    const runGuns = (elapsed, unfolding) => {
        if (warpLayer.kind === 'warp')
            arsenal.recall();
        arsenal.hold(unfolding || warpLayer.kind === 'warp' || cloak.look !== null);
        const aimed = gunsAimed;
        gunsAimed = arsenal.busy;
        if (!gunsAimed && !aimed)
            return false;
        const turned = arsenal.aiming;
        if (live.animating)
            playing += elapsed;
        const loop = live.animating ? time : 0;
        arsenal.advance(elapsed, live.animating, spins, loop, playing);
        gunsAimed = arsenal.busy;
        if (!turned && !arsenal.aiming)
            return false;
        const due = !lite && time - gunShadowAt >= GUN_SHADOW_SECONDS;
        if (arsenal.aiming && live.animating && !due)
            return false;
        gunShadowAt = time;
        return true;
    };
    const draw = (eye, seconds = 0) => {
        const elapsed = Math.min(LONGEST_STEP, Math.max(0, seconds - time));
        glowClock += Math.max(0, seconds - time) * (1 - warping.body(seconds));
        time = seconds;
        const { sky, mix } = ghost.mirrored(seconds);
        if (sky !== null)
            mirrorSky.follow(sky, mix);
        for (const worn of [look, before]) {
            if (worn === null)
                continue;
            lightSiege(worn, sieging.at(seconds));
            swayLights(worn, seconds);
        }
        const shifting = layersMoving(seconds);
        const turretsShifting = turrets.moving(seconds);
        turrets.pose(seconds, live.animating ? seconds : null);
        const looping = live.posing || (live.animating && siegeLoops());
        const hullPosed = spins !== null && (looping || shifting || clipsPending);
        if (hullPosed && spins !== null)
            poseSpins(spins, looping ? seconds : null, seconds);
        fitted.advance(elapsed, live.animating);
        cloak.advance(elapsed, live.animating);
        veil = cloak.veil();
        const gunsMoved = runGuns(elapsed, turretsShifting);
        shineGuns();
        for (const worn of [look, before])
            if (worn !== null)
                sendLights(worn);
        if (colors !== null &&
            (hullPosed || turretsShifting || turretsPending || gunsMoved || shadowStale))
            renderShadow();
        clipsPending = shifting;
        turretsPending = turretsShifting;
        const select = ghost.select(eye);
        ghost.ground(select, seconds, space, (fill < 1 && before === null) || colors === null);
        drawSkin(select, eye);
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
        if ((kind === 'warp') !== (warpLayer.kind === 'warp')) {
            if (kind === 'warp')
                warpEmitters.restart(starts);
            else
                emitters.restart(starts);
            events.warpExit.restart(kind === 'rest' ? starts : null);
            burstsEnd = starts + BURST_SECONDS;
        }
        requestClip(warpLayer, kind, animate, starts, seconds);
        if (kind === 'warp' && !animate)
            arsenal.stow();
        turrets.setWarp(kind, animate, starts, seconds);
        turretsPending = true;
    };
    const siegeShows = () => siegeLayer.clips !== null || siegeLooks.shows;
    const siegeLeavesWarp = () => siegeShows() && warpLayer.kind === 'warp';
    const moveToSiege = (on, animate, starts, now = starts) => {
        if (on !== (siegeLayer.kind === 'warp')) {
            const shift = on ? 'rest>warp' : 'warp>rest';
            const length = siegeLayer.clips?.lengths.get(shift);
            sieging.start(on ? 1 : 0, starts, warpRampLength(animate, length), now);
            if (on)
                siegeEmitters.restart(starts);
            events.siege.restart(on ? starts : null);
            events.siegeExit.restart(on ? null : starts);
            burstsEnd = starts + BURST_SECONDS;
        }
        requestClip(siegeLayer, on ? 'warp' : 'rest', animate, starts, now);
    };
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
        ghost.showPieces(placings ? dropFloatingPieces(whole, placings) : hull);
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
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spins.bones), gl.STATIC_DRAW);
            gl.enableVertexAttribArray(3);
            gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 4, 0);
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
        setSun,
        setDirt(level) {
            gl.useProgram(programs.skin.program);
            gl.uniform1f(programs.skin.uniform('dirtLevel'), dirtLevel(level));
        },
        setSiegeEntry: (entry) => setClips(siegeLayer, entry),
        setSiege(on, animate, seconds) {
            let starts = seconds;
            if (on && siegeShows()) {
                if (siegeLeavesWarp())
                    moveToWarp('rest', animate, seconds);
                if (animate)
                    starts = settlesAt(warpLayer, seconds, warpEnds);
            }
            moveToSiege(on, animate, starts, seconds);
        },
        setStances: (entry) => setClips(stanceLayer, entry),
        setWarps: (entry) => setClips(warpLayer, entry),
        setStance: (kind, animate, seconds) => requestClip(stanceLayer, kind, animate, seconds),
        setWarp: (kind, animate, seconds) => {
            let after = 0;
            if (kind === 'warp') {
                if (siegeLayer.kind === 'warp')
                    moveToSiege(false, animate, seconds);
                if (animate)
                    after = settlesAt(siegeLayer, seconds) - seconds;
            }
            moveToWarp(kind, animate, seconds, after);
        },
        playing: (seconds) => fitted.busy || arsenal.busy || seconds < burstsEnd,
        shifting(seconds) {
            return (ghost.shifting() ||
                clipsPending ||
                turretsPending ||
                layersMoving(seconds) ||
                turrets.moving(seconds) ||
                warping.moving(seconds) ||
                throttle.moving(seconds) ||
                cloak.moving ||
                gunsAimed !== arsenal.busy ||
                sieging.moving(seconds));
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
            draws = areaDraws(ghost.partTriangles, skin.areaRuns, ghost.pieces.source, skin.areaLooks?.runs ?? null, skin.finishes?.runs);
            glowRuns = shownRuns(draws, look.sets.map((texture) => texture !== null));
            draws = draws.map(groupedDraws);
            renderShadow();
            return reach;
        },
        setLayers(skin) {
            layerColors = skin.colors;
            engines = skin.engines.slice(0, MAX_ENGINES);
            boosters.set(skin.boosters);
            cones = skin.cones.slice(0, 8);
            lights.set(skin.lights, lightHues(skin.lights, skin.colors.lightColors, skin.lightTones), skin.lightSizes);
            spotlights.set(skin.spotlights);
            lookRiders();
            lights.follow(follows);
            planes.set(skin.planes, skin.planeTints);
            banners.set(skin.banners ?? null);
            haze.set(skin.haze, skin.hazeTints);
            glows.set(skin.glows, skin.glowTints);
            effects.set(skinEffects(skin));
            warping.tune({ ...skin.speed, flight: skin.flight });
            distortion.set(skinEffects(skin).flatMap(({ distortion: bend, warp }) => (bend ? [{ ...bend, warp }] : [])));
            fog.set({ draws: skin.fog, masks: [] });
            warpFog.set({ draws: skin.warpFog ?? [], masks: [] });
            warpFogged = skin.warpFog !== null;
            flames.set(skin.flames);
            warpFlames.set(skin.warpFlames ?? { draws: [], masks: [] });
            warpFlamed = skin.warpFlames !== null;
            siegeLooks = {
                shows: skin.siege !== null,
                fog: !!skin.siege?.fog,
                flames: !!skin.siege?.flames,
                emitters: !!skin.siege?.emitters,
            };
            siegeFog.set({ draws: skin.siege?.fog ?? [], masks: [] });
            siegeFlames.set(skin.siege?.flames ?? { draws: [], masks: [] });
            siegeEmitters.set(skin.siege?.emitters ?? { ...skin.emitters, emitters: [] });
            for (const [event, layer] of Object.entries(events))
                layer.set(skin.events[event]);
            emitters.set(skin.emitters);
            warpEmitters.set(skin.warpEmitters ?? { ...skin.emitters, emitters: [] });
            warpEmitted = skin.warpEmitters !== null;
            shedding.reset([
                skin.emitters,
                skin.warpEmitters,
                skin.siege?.emitters,
                ...Object.values(skin.events),
            ].some((set) => !!set && set.emitters.length > 0), [
                skin.flames,
                skin.warpFlames,
                { draws: skin.fog, masks: [] },
                { draws: skin.warpFog ?? [], masks: [] },
                skin.siege?.flames ?? null,
                { draws: skin.siege?.fog ?? [], masks: [] },
            ].some((set) => set !== null && set.draws.length + set.masks.length > 0));
            if (siegeLayer.kind === 'warp' && siegeLeavesWarp())
                moveToWarp('rest', false, time);
        },
        setTransition(style) {
            transition = style;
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
            arsenal.place(placed);
            if (colors !== null)
                renderShadow();
        },
        arm(turret, arms) {
            arsenal.arm(turret, arms);
        },
        setGuns(slots, speeds) {
            arsenal.want(slots, speeds);
        },
        setModules(modules, animate) {
            fitted.run(modules, live.animating);
            arsenal.run(modules, live.animating);
            const hiding = modules.find(({ kind }) => kind === 'cloak')?.look;
            cloak.want(hiding?.kind === 'cloak' ? hiding : null, animate && live.animating);
        },
        setThrottle(on, animate, seconds) {
            throttle.start(on ? 1 : 0, seconds, animate ? THROTTLE_SECONDS : 0, seconds);
        },
        setEmblems(logos) {
            banners.wear(logos);
            for (const worn of [look, before])
                if (worn !== null)
                    relight(worn);
            if (spins !== null)
                placeLamps(spins);
        },
        setOpaques(placed) {
            opaques.set(placed);
            opaques.dropUnplaced();
            if (colors !== null)
                renderShadow();
        },
        setAlive(alive) {
            live = liveness(alive, spins);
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

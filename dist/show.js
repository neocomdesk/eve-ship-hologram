import { Camera } from "./camera.js";
import { addControls } from "./controls.js";
import { loadFiles } from "./load.js";
import { slowFrames } from "./fog.js";
import { createScene } from "./scene.js";
import { skinBitmaps } from "./skin.js";
import { layerDip, layerLook, layersDue, nextSkinStep, SWITCH_MS, } from "./skinSwitch.js";
import { isStanceKind } from "./stances.js";
const SUPERSAMPLE = 2;
const LITE_SUPERSAMPLE = 1.5;
const LITE_FRAME_MS = 1000 / 30;
const LITE_FRAME_JITTER_MS = 4;
const LITE_SLOW_SCALE = 2 / 3;
const MAX_CANVAS = 2048;
const MAX_PIXELS = 2048 * 1280;
export function canvasSize(width, height, supersample = SUPERSAMPLE) {
    const scale = Math.min(supersample, MAX_CANVAS / Math.max(width, height, 1), Math.sqrt(MAX_PIXELS / Math.max(width * height, 1)));
    return [Math.round(width * scale), Math.round(height * scale)];
}
export function skipsFrame(lite, busy, now, drawnAt) {
    return lite && !busy && now - drawnAt < LITE_FRAME_MS - LITE_FRAME_JITTER_MS;
}
export function poseBeforeSkin(pose, signal, scene, posed) {
    return pose.then((idle) => {
        if (idle === null || signal.aborted || scene.skinned)
            return;
        posed(scene.setPose(idle));
    }, () => undefined);
}
export async function showShip(canvas, hologram, typeId, { signal, controls = canvas, glide = true, onLost, compact = false, pose, stances, stance, warps, warp = false, sieges, siege = false, highSlots, subsystems, transparent = false, padding = 0, skinTransition = 'blocks', turrets, }) {
    signal.throwIfAborted();
    const gl = canvas.getContext('webgl2', { alpha: true, depth: false, antialias: false });
    if (gl === null)
        throw new Error('This browser has no WebGL 2');
    const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
    signal.addEventListener('abort', free, { once: true });
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        if (!signal.aborted)
            onLost?.();
    });
    let scene;
    let files;
    try {
        files = await loadFiles(hologram, typeId, signal);
        try {
            signal.throwIfAborted();
            scene = createScene(gl, files);
        }
        finally {
            for (const bitmap of [...files.normalMaps, ...files.nebula, files.grid])
                bitmap.close();
        }
    }
    catch (error) {
        free();
        throw error;
    }
    scene.setBackground(null, transparent, false);
    scene.setPadding(padding);
    scene.setTransition(skinTransition);
    scene.setLite(compact);
    const camera = new Camera(files.hull.radius / files.hull.size, glide);
    let frame;
    let last;
    let switching = null;
    let shownLayers = null;
    const closeSkin = (skin) => {
        for (const bitmap of skinBitmaps(skin))
            bitmap?.close();
    };
    const showLayers = (skin) => {
        scene.setLayers(skin);
        shownLayers = layerLook(skin);
        closeSkin(skin);
    };
    let alive = false;
    let animated = false;
    let expanded = false;
    let visible = true;
    let drawnAt = -Infinity;
    let busy = false;
    const lite = () => compact && !expanded;
    const slow = slowFrames();
    const render = (now) => {
        if (skipsFrame(lite(), busy, now, drawnAt)) {
            frame = requestAnimationFrame(render);
            return;
        }
        drawnAt = now;
        const elapsed = now - (last ?? now);
        const moving = camera.move(elapsed);
        let filling = false;
        if (switching !== null) {
            const progress = Math.min(1, switching.from + (now - switching.at) / SWITCH_MS);
            switching.progress = progress;
            const eased = progress * progress * (3 - 2 * progress);
            if (switching.kind === 'reveal')
                scene.setFill(eased);
            else {
                if (switching.pending && layersDue(progress)) {
                    showLayers(switching.pending);
                    switching.pending = null;
                }
                scene.setSweep(eased, layerDip(progress, switching.changed));
            }
            filling = progress < 1;
            if (!filling)
                switching = null;
        }
        scene.draw(camera.eye, now / 1000);
        busy = moving || filling;
        const pace = lite() ? elapsed * LITE_SLOW_SCALE : elapsed;
        if (alive && !moving && !filling && scene.foggy && slow(pace))
            scene.dropFog();
        const again = moving || filling || (alive && visible) || scene.shifting(now / 1000);
        last = again ? now : undefined;
        frame = again ? requestAnimationFrame(render) : undefined;
    };
    const wake = () => {
        frame ??= requestAnimationFrame(render);
    };
    const resize = () => {
        [canvas.width, canvas.height] = canvasSize(canvas.clientWidth, canvas.clientHeight, lite() ? LITE_SUPERSAMPLE : SUPERSAMPLE);
        scene.draw(camera.eye, performance.now() / 1000);
        wake();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
        visible = entry?.isIntersecting ?? true;
        if (visible)
            wake();
    });
    visibility.observe(canvas);
    const touchTilts = controls === null ? null : addControls(controls, camera, wake, signal);
    signal.addEventListener('abort', () => {
        observer.disconnect();
        visibility.disconnect();
        if (frame !== undefined)
            cancelAnimationFrame(frame);
        if (switching?.pending)
            closeSkin(switching.pending);
    });
    if (isStanceKind(stance))
        scene.setStance(stance, false, performance.now() / 1000);
    const posed = pose
        ? poseBeforeSkin(pose, signal, scene, (reach) => {
            camera.refit(reach);
            wake();
        })
        : Promise.resolve();
    if (warp)
        scene.setWarp('warp', false, performance.now() / 1000);
    if (siege)
        scene.setSiege(true, false, performance.now() / 1000);
    const clipsFrom = (clips, set) => {
        if (!clips)
            return;
        void Promise.all([clips, posed]).then(([entry]) => {
            if (entry === null || signal.aborted)
                return;
            const reach = set(entry);
            if (reach !== null)
                camera.refit(reach);
            wake();
        }, () => undefined);
    };
    clipsFrom(stances, scene.setStances);
    clipsFrom(warps, scene.setWarps);
    clipsFrom(sieges, scene.setSiegeEntry);
    let turretRequest = 0;
    let fitSlots = highSlots ?? [];
    let fitSubsystems = subsystems ?? [];
    const placeTurrets = () => {
        if (!turrets)
            return;
        const request = ++turretRequest;
        void turrets(fitSlots, fitSubsystems).then((placed) => {
            if (signal.aborted || request !== turretRequest)
                return;
            scene.setTurrets(placed);
            wake();
        }, () => undefined);
    };
    if (highSlots)
        placeTurrets();
    const liven = () => {
        alive = animated;
        if (scene.skinned)
            scene.setAlive(alive);
        wake();
    };
    return {
        partCount: files.hull.parts.length,
        setExpanded(on) {
            if (signal.aborted)
                return;
            expanded = on;
            scene.setLite(lite());
            touchTilts?.(on);
            resize();
            liven();
        },
        setStance(kind, animate) {
            if (signal.aborted || !isStanceKind(kind))
                return;
            scene.setStance(kind, animate, performance.now() / 1000);
            wake();
        },
        setBackground(faces, transparent, fade) {
            if (signal.aborted) {
                for (const bitmap of faces ?? [])
                    bitmap.close();
                return;
            }
            scene.setBackground(faces, transparent, fade);
            for (const bitmap of faces ?? [])
                bitmap.close();
            wake();
        },
        setPadding(value) {
            if (signal.aborted)
                return;
            scene.setPadding(value);
            wake();
        },
        capture() {
            return new Promise((resolve, reject) => {
                if (signal.aborted) {
                    reject(new Error('The ship is no longer shown'));
                    return;
                }
                scene.draw(camera.eye, performance.now() / 1000);
                canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The canvas could not be saved'))), 'image/png');
            });
        },
        setHighSlots(slots) {
            if (signal.aborted)
                return;
            fitSlots = slots;
            placeTurrets();
        },
        setSubsystems(ids) {
            if (signal.aborted)
                return;
            fitSubsystems = ids;
            placeTurrets();
        },
        setWarp(on, animate) {
            if (signal.aborted)
                return;
            scene.setWarp(on ? 'warp' : 'rest', animate, performance.now() / 1000);
            wake();
        },
        setSiege(on, animate) {
            if (signal.aborted)
                return;
            scene.setSiege(on, animate, performance.now() / 1000);
            wake();
        },
        applySkin(skin, animate) {
            if (signal.aborted) {
                closeSkin(skin);
                return;
            }
            animated = animate;
            alive = animate;
            const step = nextSkinStep(scene.skinned, animate, switching);
            if (switching?.pending)
                closeSkin(switching.pending);
            camera.refit(scene.setSkin(skin, alive, step.keep));
            scene.setOpaques(skin.opaques);
            if (step.kind === 'sweep') {
                switching = {
                    kind: 'sweep',
                    from: step.from,
                    at: performance.now(),
                    progress: step.from,
                    pending: skin,
                    changed: shownLayers !== layerLook(skin),
                };
                scene.setSweep(Math.max(step.from, 0.0001), 1);
            }
            else {
                showLayers(skin);
                scene.setSweep(1);
                if (step.kind === 'reveal') {
                    switching = {
                        kind: 'reveal',
                        from: step.from,
                        at: performance.now(),
                        progress: step.from,
                        pending: null,
                        changed: false,
                    };
                    scene.setFill(Math.max(step.from, 0.0001));
                }
                else {
                    switching = null;
                    scene.setFill(1);
                }
            }
            wake();
        },
    };
}

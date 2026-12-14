import { Camera } from "./camera.js";
import { addControls } from "./controls.js";
import { loadFiles } from "./load.js";
import { slowFrames } from "./fog.js";
import { createScene } from "./scene.js";
import { skinBitmaps } from "./skin.js";
import { isStanceKind } from "./stances.js";
const FILL_MS = 1300;
const SUPERSAMPLE = 2;
const MAX_CANVAS = 2048;
const MAX_PIXELS = 2048 * 1280;
export function canvasSize(width, height) {
    const scale = Math.min(SUPERSAMPLE, MAX_CANVAS / Math.max(width, height, 1), Math.sqrt(MAX_PIXELS / Math.max(width * height, 1)));
    return [Math.round(width * scale), Math.round(height * scale)];
}
export function poseBeforeSkin(pose, signal, scene, posed) {
    return pose.then((idle) => {
        if (idle === null || signal.aborted || scene.skinned)
            return;
        posed(scene.setPose(idle));
    }, () => undefined);
}
export async function showShip(canvas, hologram, typeId, { signal, controls = canvas, glide = true, onLost, compact = false, pose, stances, stance, warps, warp = false, highSlots, turrets, }) {
    signal.throwIfAborted();
    const gl = canvas.getContext('webgl2', { alpha: false, depth: false, antialias: false });
    if (gl === null)
        throw new Error('This browser has no WebGL 2');
    const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
    signal.addEventListener('abort', free, { once: true });
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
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
    const camera = new Camera(files.hull.radius / files.hull.size, glide);
    let frame;
    let last;
    let fillStart;
    let alive = false;
    let animated = false;
    let expanded = false;
    let visible = true;
    const slow = slowFrames();
    const render = (now) => {
        const elapsed = now - (last ?? now);
        const moving = camera.move(elapsed);
        let filling = false;
        if (fillStart !== undefined) {
            const progress = Math.min(1, (now - fillStart) / FILL_MS);
            scene.setFill(progress * progress * (3 - 2 * progress));
            filling = progress < 1;
            if (!filling)
                fillStart = undefined;
        }
        scene.draw(camera.eye, now / 1000);
        if (alive && !moving && !filling && scene.foggy && slow(elapsed))
            scene.dropFog();
        const again = moving || filling || (alive && visible) || scene.shifting(now / 1000);
        last = again ? now : undefined;
        frame = again ? requestAnimationFrame(render) : undefined;
    };
    const wake = () => {
        frame ??= requestAnimationFrame(render);
    };
    const observer = new ResizeObserver(() => {
        [canvas.width, canvas.height] = canvasSize(canvas.clientWidth, canvas.clientHeight);
        scene.draw(camera.eye, performance.now() / 1000);
        wake();
    });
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
    let turretRequest = 0;
    const placeTurrets = (slots) => {
        if (!turrets)
            return;
        const request = ++turretRequest;
        void turrets(slots).then((placed) => {
            if (signal.aborted || request !== turretRequest)
                return;
            scene.setTurrets(placed);
            wake();
        }, () => undefined);
    };
    if (highSlots)
        placeTurrets(highSlots);
    const liven = () => {
        alive = animated && (expanded || !compact);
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
            touchTilts?.(on);
            liven();
        },
        setStance(kind, animate) {
            if (signal.aborted || !isStanceKind(kind))
                return;
            scene.setStance(kind, animate, performance.now() / 1000);
            wake();
        },
        setHighSlots(slots) {
            if (!signal.aborted)
                placeTurrets(slots);
        },
        setWarp(on, animate) {
            if (signal.aborted)
                return;
            scene.setWarp(on ? 'warp' : 'rest', animate, performance.now() / 1000);
            wake();
        },
        applySkin(skin, animate) {
            if (signal.aborted) {
                for (const bitmap of skinBitmaps(skin))
                    bitmap?.close();
                return;
            }
            animated = animate;
            alive = animate && (expanded || !compact);
            camera.refit(scene.setSkin(skin, alive));
            for (const bitmap of skinBitmaps(skin))
                bitmap?.close();
            if (animate) {
                scene.setFill(0.0001);
                fillStart = performance.now();
            }
            else {
                scene.setFill(1);
            }
            wake();
        },
    };
}

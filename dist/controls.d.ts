import type { Camera } from './camera.js';
export declare function addControls(element: HTMLElement, camera: Camera, onMove: () => void, signal: AbortSignal): (tilts: boolean) => void;

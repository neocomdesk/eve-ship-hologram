import { clamp } from './math.ts';
const REST_ZOOM = 1.475;
export const DISTANCE = 2.7 / REST_ZOOM;
const [ZOOMED_IN, ZOOMED_OUT] = [Math.log(1 / 6), Math.log(1.96 * 1.35)];
const [YAW, PITCH] = [0.628, 0.5];
const STEEPEST = 1.5;
const SPEED = 0.006;
export interface Eye {
  position: number[];
  view: number[];
  lens: number;
}
export class Camera {
  #target: readonly [number, number, number, number];
  #current: readonly [number, number, number, number];
  constructor(reach: number, glide = true) {
    const rest = Math.log(DISTANCE * reach);
    this.#target = [YAW, PITCH, 0, rest];
    this.#current = glide ? [YAW + 0.8, PITCH + 0.2, ZOOMED_OUT, rest] : this.#target;
  }
  refit(reach: number) {
    const [yaw, pitch, zoom] = this.#target;
    this.#target = [yaw, pitch, zoom, Math.log(DISTANCE * reach)];
  }
  rotate(yaw: number, pitch: number) {
    const [oldYaw, oldPitch, zoom, rest] = this.#target;
    const slowed = Math.min(1, Math.exp(zoom));
    this.#target = [
      oldYaw + yaw * slowed,
      clamp(oldPitch + pitch * slowed, -STEEPEST, STEEPEST),
      zoom,
      rest,
    ];
  }
  zoom(factor: number) {
    const [yaw, pitch, zoom, rest] = this.#target;
    this.#target = [yaw, pitch, clamp(zoom + Math.log(factor), ZOOMED_IN, ZOOMED_OUT), rest];
  }
  move(milliseconds: number): boolean {
    const left = Math.exp(-SPEED * milliseconds);
    const step = (i: 0 | 1 | 2 | 3) => this.#target[i] + (this.#current[i] - this.#target[i]) * left;
    this.#current = [step(0), step(1), step(2), step(3)];
    return this.#current.some((value, i) => Math.abs(value - this.#target[i]!) > 0.0002);
  }
  get eye(): Eye {
    const [yaw, pitch, zoom, rest] = this.#current;
    const [sinYaw, cosYaw, sinPitch, cosPitch] = [
      Math.sin(yaw),
      Math.cos(yaw),
      Math.sin(pitch),
      Math.cos(pitch),
    ];
    const back = [sinYaw * cosPitch, sinPitch, cosYaw * cosPitch];
    const right = [cosYaw, 0, -sinYaw];
    const up = [-sinYaw * sinPitch, cosPitch, -cosYaw * sinPitch];
    return {
      position: back.map((value) => value * Math.exp(rest)),
      view: [0, 1, 2].flatMap((axis) => [right[axis]!, up[axis]!, -back[axis]!]),
      lens: Math.exp(-zoom),
    };
  }
}

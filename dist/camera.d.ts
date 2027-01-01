export declare const DISTANCE: number;
export interface Eye {
    position: number[];
    view: number[];
    lens: number;
}
export declare class Camera {
    #private;
    constructor(reach: number, glide?: boolean);
    refit(reach: number): void;
    rotate(yaw: number, pitch: number): void;
    zoom(factor: number): void;
    move(milliseconds: number): boolean;
    get eye(): Eye;
}

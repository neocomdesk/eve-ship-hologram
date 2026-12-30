export interface SunPosition {
    direction: number;
    height: number;
}
type Axis = [number, number, number];
export declare const DEFAULT_SUN: Readonly<SunPosition>;
export declare function sunAxes(sun: SunPosition | null): {
    towards: Axis;
    right: Axis;
    up: Axis;
};
export {};

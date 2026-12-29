export interface TrafficDraw<Texture> {
    track: number[];
    width: number;
    rows: number;
    instances: number[];
    map: Texture;
    frame: number[];
    unit: number;
    glow1: number[];
    glow2: number[];
    booster: number[];
    sizes: number[];
    path: number[];
    sprite: number[];
}
export declare const INSTANCE_FLOATS = 8;
export declare function isTraffic(value: unknown): value is TrafficDraw<string>;

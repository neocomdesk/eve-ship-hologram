export type CloakKeys = [time: number, value: number][];
export interface CloakLayer<Texture> {
    color: number[];
    noise: number[];
    map: Texture;
}
export interface CloakLook<Texture> {
    length: number;
    hidden: CloakKeys;
    lit: CloakKeys;
    bent: CloakKeys;
    noise: Texture;
    crossings: CloakLayer<Texture>[];
    shimmers: (CloakLayer<Texture> & {
        transform: number[];
        scroll: number[];
    })[];
    bend: {
        factors: number[];
        cells: number[];
        map: Texture;
    };
    starts: number[];
}
export declare function readCloak(value: unknown, starts: unknown): CloakLook<string> | null;
export declare const cloakMaps: <Texture>({ crossings, shimmers, bend }: CloakLook<Texture>) => Texture[];
export declare function withCloakTextures<From, To>(look: CloakLook<From>, textureOf: (map: From) => To, volumeOf: (map: From) => To): CloakLook<To>;
export declare function keyAt(keys: CloakKeys, time: number): number;
export interface Veil {
    hidden: number;
    lit: number;
    bent: number;
    centre: [number, number, number];
    reach: number;
}
export declare function veilAt({ hidden, lit, bent, starts }: CloakLook<unknown>, time: number, pick: number): Veil;
export declare function createCloak<Look extends CloakLook<unknown>>(random?: () => number): {
    want(next: Look | null, moving: boolean): void;
    advance(elapsed: number, moving: boolean): void;
    readonly look: Look | null;
    readonly moving: boolean;
    readonly time: number;
    veil: () => Veil;
};

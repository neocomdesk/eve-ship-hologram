export declare const LOGO_SIZE = 512;
export declare const ALLIANCE_USAGE = 0;
export declare const CORPORATION_USAGE = 1;
export declare const BANNER_VERTEX_FLOATS = 9;
export interface Emblems {
    allianceId?: number | null;
    corporationId?: number | null;
}
export interface LogoKinds {
    corporation: boolean;
    alliance: boolean;
}
export interface BannerLook<Texture> {
    maps: Texture[];
    layer1: number[];
    layer2: number[];
    scroll: number[];
    color: number[];
}
export interface Banners<Texture> extends BannerLook<Texture> {
    items: number[][];
    lights: number[][];
    inners: number[];
}
export type Logos = (ImageBitmap | null)[];
export declare function readBanners(look: unknown, entry: unknown): Banners<string> | null;
export declare function logoKinds(banners: Banners<string> | null): LogoKinds;
export declare function logoUrls({ allianceId, corporationId }: Emblems): (string | null)[];
export declare function loadLogos(emblems: Emblems, signal: AbortSignal): Promise<Logos>;
export declare function bannerGeometry(items: readonly number[][]): {
    data: Float32Array<ArrayBuffer>;
    runs: {
        usage: number;
        first: number;
        count: number;
    }[];
};
export declare function bannerLights({ lights, inners }: Pick<Banners<unknown>, 'lights' | 'inners'>, averages: readonly (readonly number[] | null)[]): Pick<Banners<unknown>, 'lights' | 'inners'>;

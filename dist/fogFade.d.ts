export declare const FOG_FADE_SECONDS = 1.2;
export declare function createFogFade(): {
    start(time: number): void;
    reset(): void;
    level(time: number): number;
    readonly fading: boolean;
};

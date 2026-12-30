export const WEAPON_CONSTANTS = {
    laser: ['Intensity', 'FlareIntensity', 'Clouds', 'SplashIntensity', 'Flicker', 'Color'],
    projectile: ['Intensity', 'FireParams', 'FlareIntensity', 'Shots', 'Flicker', 'Color'],
    artillery: [
        'Intensity',
        'FireParams',
        'FlareIntensity',
        'Clouds',
        'Shots',
        'Flashes',
        'Flicker',
        'Color',
    ],
    blast: ['Intensity', 'FireParams', 'FlareIntensity', 'Shots', 'Clouds', 'Flicker', 'Color'],
    atomic: [
        'Properties',
        'StretchStartFlare',
        'FlareIntensity',
        'Clouds',
        'SplashIntensity',
        'Border',
        'CoreFireAnimation',
        'CoreFireLook',
        'CoreVortexAnimation',
        'CoreVortexLook',
        'Flicker',
        'Color',
    ],
};
const MAPS = ['CloudMap', 'FalloffMap', 'NoiseMap'];
export const weaponMaps = (kind) => kind === 'blast' ? [...MAPS, 'StretchFalloffMap', 'ShotsMap'] : MAPS;
export const isWeaponKind = (value) => typeof value === 'string' && Object.hasOwn(WEAPON_CONSTANTS, value);
export const AIM_ROLES = { yaw: 1, counter: 2, pitch: 3, height: 4, arm: 4 };

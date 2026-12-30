export declare const WEAPON_CONSTANTS: {
    laser: string[];
    projectile: string[];
    artillery: string[];
    blast: string[];
    atomic: string[];
};
export type WeaponKind = keyof typeof WEAPON_CONSTANTS;
export declare const weaponMaps: (kind: WeaponKind) => string[];
export declare const isWeaponKind: (value: unknown) => value is WeaponKind;
export declare const AIM_ROLES: {
    readonly yaw: 1;
    readonly counter: 2;
    readonly pitch: 3;
    readonly height: 4;
    readonly arm: 4;
};

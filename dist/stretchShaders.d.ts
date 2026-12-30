import { type Shaders } from './shaders.js';
import { type WeaponKind } from './weaponKinds.js';
export declare const STRETCH_SHADERS: Record<WeaponKind, Shaders>;
export declare function drawnQuads(kind: WeaponKind, quads: number): number;

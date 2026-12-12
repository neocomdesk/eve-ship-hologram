export interface ShipFiles {
    mesh: string;
    normalMaps: string[];
}
export interface ShipIndex {
    types: Record<string, string>;
    hulls: Record<string, ShipFiles>;
}
export interface Backdrop {
    nebula: string[];
    grid: string;
}
export interface ShipSet {
    ship(typeId: number): ShipFiles | undefined;
    backdrop: Backdrop;
}
export interface HologramUrls {
    baseUrl: string;
    backdropUrl?: string;
}
export declare function readHologram(index: ShipIndex, urls: HologramUrls): ShipSet;
export declare function shipFiles(index: ShipIndex, urls: HologramUrls): string[];
export declare function fetchShipIndex(baseUrl: string): Promise<ShipIndex>;

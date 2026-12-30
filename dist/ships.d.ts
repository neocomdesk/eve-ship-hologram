export interface ShipFiles {
    mesh: string;
    normalMaps: string[];
}
export interface ShipIndex {
    types: Record<string, string>;
    hulls: Record<string, ShipFiles>;
    bodies?: Record<string, string>;
}
export interface Backdrop {
    nebula: string[];
    grid: string;
    studio: string[];
    sky(name: string): string[];
}
export interface ShipSet {
    ship(typeId: number): ShipFiles | undefined;
    files(named: ShipFiles): ShipFiles;
    bodies(typeId: number): {
        hull: string;
        list: string;
    } | undefined;
    backdrop: Backdrop;
}
export interface HologramUrls {
    baseUrl: string;
    backdropUrl?: string;
}
export declare function folders({ baseUrl, backdropUrl }: HologramUrls): Required<HologramUrls>;
export declare function readHologram(index: ShipIndex, given: HologramUrls): ShipSet;
export declare function shipFiles(index: ShipIndex, given: HologramUrls): string[];
export declare function fetchShipIndex(baseUrl: string): Promise<ShipIndex>;

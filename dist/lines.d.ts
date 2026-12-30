export declare const LINE_FLOATS = 15;
export interface LineDraw<Texture> {
    map: Texture;
    rows: number[][];
}
export declare const isLines: (value: unknown) => value is LineDraw<string>;

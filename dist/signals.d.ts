export type Signal = number | 't' | [name: string, ...parts: unknown[]];
export type SignalAt = (time: number) => number;
export declare function noiseAt(at: number, damping: number, frequency: number, octaves: number): number;
export declare function keyedAt(keys: number[], at: number, loops: boolean): number;
export declare function signalAt(signal: unknown): SignalAt | null;

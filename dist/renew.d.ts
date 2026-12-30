export type Renew = (kept: ReadonlySet<unknown>) => void;
export declare function trackResources(gl: WebGL2RenderingContext): Renew;

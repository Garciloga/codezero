export type Stop=[offset:number,color:string,opacity?:number];
export type Gradient=
 |{type:"linear";x1:number;y1:number;x2:number;y2:number;stops:Stop[]}
 |{type:"radial";cx:number;cy:number;r:number;stops:Stop[]};
export type Layer={name:string;part:"ground"|"ring"|"ribbon";d:string;width?:number;fill?:Gradient;stroke?:Gradient};
export const BRAND_GROUND:string;
export const BRAND_LAYERS:Layer[];
export const BRAND_BOX:string;
export function openingSvg():string;
export function markSvg():string;
export function tabIconSvg():string;
export function splashVector():string;
export function launcherVector():string;
export function wordmarkGroup():string;

export function buildPdf(blocks:{text?:string;size?:number;bold?:boolean;gap?:number}[],options?:{title?:string}):Uint8Array;
export function encode(text:string):number[];
export function wrap(text:string,size:number,max:number):string[];

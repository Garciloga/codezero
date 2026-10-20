export type BIMode='simulated'|'live';
export type BIQuery={from:string;to:string;segment:string;mode:BIMode};
export class BIQueryError extends Error {code:string;status:number;constructor(code:string);}
export function parseBIQuery(search:Record<string,string|string[]|undefined>,now?:Date):BIQuery;

type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error?:{code?:string}|null}>;
export const ENTITY:Record<string,string>;export const OPERATION:Record<string,string>;
export function buildParameters(input:Record<string,string>):Record<string,number>;
export function buildLocationEdit(input:Record<string,unknown>):Record<string,unknown>;
export function auditChanges(before:Record<string,unknown>|null,after:Record<string,unknown>|null):{field:string;before:unknown;after:unknown}[];
export function createSettings(rpc:Rpc,org:string,scope:"assets"|"operations"):{read(kind:"grants"|"audit"|"parameters"|"policies"|"location",location?:string|null):Promise<unknown>;readAudit(after?:string|null):Promise<{items:Record<string,unknown>[];nextCursor:string|null}>;update(kind:"location_edit"|"parameters",fields:Record<string,unknown>,requestId:string):Promise<{ok:true}|{ok:false;message:string}>};

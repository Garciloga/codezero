export function ownsV21Metadata(event:unknown):boolean;
export function processSignedV21Initial(input:{event:unknown;env:Record<string,string|undefined>;stripe:unknown;loadOrder:(order:string,org:string)=>Promise<unknown>;accept:(receipt:unknown)=>Promise<unknown>}):Promise<boolean>;

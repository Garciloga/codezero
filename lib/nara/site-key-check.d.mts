export declare function classifyKeyCheck(status:number):{ok:boolean;verdict:'VALID'|'INVALID_KEY'|'FORBIDDEN'|'TABLE_MISSING'|'UNEXPECTED';detail:string};
export declare function keyCheckPreconditions(env:Record<string,string|undefined>):{ready:boolean;reason:string|null};

export function encryptSlackSecret(value:string,env?:Record<string,string|undefined>):string;
export function decryptSlackSecret(value:string,env?:Record<string,string|undefined>):string;
export function hashSlackState(value:string):string;

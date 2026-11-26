export function qaReceiptExecutor(env:Record<string,string|undefined>):((sql:string,parameters:unknown[])=>Promise<unknown[]>)|undefined;
export function qaOrderLoader(env:Record<string,string|undefined>):(orderId:string,organizationId:string)=>Promise<unknown>;

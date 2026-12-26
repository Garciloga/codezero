export declare const BI_REFRESH_LOOKBACK_DAYS:number;
export declare function authorizedScheduler(request:Request,secret:string|undefined):boolean;
export declare function refreshDays(now?:Date,lookback?:number):string[];
type RPC=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:{message?:string}|null}>;
export declare function handleBIRefreshRequest(request:Request,options:{secret:string|undefined;rpc:RPC;now?:Date}):Promise<Response>;

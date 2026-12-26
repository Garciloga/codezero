type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error?:{code?:string}|null}>;
export type LookupItem={value:string;label:string;details:Record<string,unknown>};
export function createInventoryTransport(rpc:Rpc,organizationId:string):{
 submitCommand(command:{kind:string;fields:Record<string,unknown>},requestId:string):Promise<{ok:true;orderId?:string;lineId?:string|null}|{ok:false;message:string}>;
 loadDashboard(scope:"assets"|"operations"):Promise<unknown[]>;
 lookup(locationId:string,scope:"assets"|"operations",kind:"product"|"category"|"supplier"|"asset"|"order"|"order_history"|"order_receiving",options?:{after?:string|null;limit?:number}):Promise<{items:LookupItem[];nextCursor:string|null}>;
};

export type BusinessAlertsResult={status:'ok'|'partial'|'failed'|'disabled';companies:number;items:number;notices:number;failed:number};
export function runBusinessAlerts(scan:()=>PromiseLike<{data:unknown;error:unknown}>,options?:{enabled?:boolean;log?:(line:string)=>void}):Promise<BusinessAlertsResult>;

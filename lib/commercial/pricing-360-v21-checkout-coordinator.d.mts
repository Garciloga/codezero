export function checkoutBoundary(env:Record<string,string|undefined>):boolean;
export function startQaCheckout(args:{env:Record<string,string|undefined>;stripe:unknown;store:unknown;actor:{id:string};request:unknown;now:number}):Promise<{orderId:string;sessionId:string;url:string;status:'session_bound';testOnly:true;grantsEntitlements:false;liveCharge:false}>;

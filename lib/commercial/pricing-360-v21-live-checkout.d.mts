export const checkoutConsent: string;
type Env=Record<string,string|undefined>;
type Selection={organizationId:string;requestKey:string;plan:string;interval:string;seats:number;consentVersion:string};
export function liveCheckoutConfigured(env:Env):boolean;
export function startLiveCheckout(input:{
  env:Env; actor:{id:string}; selection:unknown; stripe:unknown; now:number;
  store:{
    reserve:(request:Selection & {actorId:string})=>Promise<unknown>;
    bind:(request:{orderId:string;organizationId:string;actorId:string;sessionId:string})=>Promise<unknown>;
  };
}):Promise<{url:string;grantsEntitlements:false}>;

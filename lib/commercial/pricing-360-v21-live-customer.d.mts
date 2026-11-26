type Env=Record<string,string|undefined>;
export function liveCustomerSetupConfigured(env:Env):boolean;
export function setupLiveCustomer(input:{
  env:Env; stripe:unknown; actor:{id:string}; organizationId:string; postalCode:unknown; now:number;
  store:{
    reserve:(input:{organizationId:string;actorId:string;postalCode:string})=>Promise<unknown>;
    bind:(input:{organizationId:string;actorId:string;setupId:string;customerId:string})=>Promise<unknown>;
  };
}):Promise<{ready:true}>;

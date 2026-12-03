export function expireSignedV21Checkout(input:{
  event:unknown;
  env:Record<string,string|undefined>;
  stripe:unknown;
  expire:(reference:{
    orderId:string;organizationId:string;sessionId:string;customerId:string;plan:string;expiresAt:number;
  })=>Promise<unknown>;
}):Promise<void>;

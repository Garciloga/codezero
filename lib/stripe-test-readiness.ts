/** No live Stripe access. A fail-closed check of separate TEST credentials. */
export type StripeTestEnv={STRIPE_TEST_SECRET_KEY?:string;STRIPE_TEST_WEBHOOK_SECRET?:string;STRIPE_TEST_STARTER_PRICE_ID?:string;STRIPE_TEST_PRO_PRICE_ID?:string;STRIPE_TEST_APP_URL?:string};
export function stripeTestReadiness(env:StripeTestEnv){
 const required=["STRIPE_TEST_SECRET_KEY","STRIPE_TEST_WEBHOOK_SECRET","STRIPE_TEST_STARTER_PRICE_ID","STRIPE_TEST_PRO_PRICE_ID","STRIPE_TEST_APP_URL"] as const;
 const missing=required.filter(k=>!env[k]?.trim());
 if(missing.length)return {ready:false,missing,reasons:["Configure an isolated Stripe Test environment; never use live credentials."]};
 const reasons:string[]=[];
 if(!env.STRIPE_TEST_SECRET_KEY!.startsWith("sk_test_"))reasons.push("STRIPE_TEST_SECRET_KEY must be a test key");
 if(!env.STRIPE_TEST_WEBHOOK_SECRET!.startsWith("whsec_"))reasons.push("Missing test webhook signing secret");
 if(env.STRIPE_TEST_STARTER_PRICE_ID===env.STRIPE_TEST_PRO_PRICE_ID)
  reasons.push("Test plans cannot use the same price");
 for(const key of ["STRIPE_TEST_STARTER_PRICE_ID","STRIPE_TEST_PRO_PRICE_ID"] as const)
  if(!/^price_[A-Za-z0-9]+$/.test(env[key]!))reasons.push(key+" is not a Stripe price identifier");
 try{
  const u=new URL(env.STRIPE_TEST_APP_URL!);
  if(u.username||u.password||u.hash)reasons.push("Test callback URL must not contain credentials or fragments");
  const local=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
  if(u.protocol!=='https:'&&!(u.protocol==='http:'&&local))
   reasons.push("Test callback must be HTTPS, except local loopback HTTP");
 }catch{reasons.push("Test callback URL is invalid");}
 return {ready:reasons.length===0,missing,reasons};
}

/** Read-only validation of retrieved Stripe Test prices; does not perform any payment. */
export type StripeTestPrice={
 id:string;livemode:boolean;active:boolean;currency:string;
 type:string;tax_behavior:string;unit_amount:number|null;
 recurring:{interval:string}|null;
};
export function stripeTestCatalogReadiness(
 env:StripeTestEnv,prices:readonly StripeTestPrice[]){
 const configuration=stripeTestReadiness(env);
 const reasons=[...configuration.reasons];
 if(!configuration.ready)return {ready:false,reasons};
 const expected=[env.STRIPE_TEST_STARTER_PRICE_ID!,env.STRIPE_TEST_PRO_PRICE_ID!];
 if(prices.length!==2||new Set(prices.map(p=>p.id)).size!==2)
  reasons.push("Exactly two distinct test prices are required");
 for(const id of expected){
  const price=prices.find(p=>p.id===id);
  if(!price){reasons.push("Configured test price not found");continue;}
  if(price.livemode||!price.active||price.currency!=='mxn'||
     price.type!=='recurring'||price.recurring?.interval!=='month'||
     price.tax_behavior!=='exclusive'||!Number.isInteger(price.unit_amount)||
     (price.unit_amount??0)<=0)
   reasons.push("Test price must be active MXN monthly, tax exclusive, and non-live");
 }
 return {ready:reasons.length===0,reasons};
}

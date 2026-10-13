/**
 * Stripe Test-friendly subscription period and recovery policy.
 * Pure functions: no outgoing email, mutation, Stripe calls or secrets.
 * Never extend paid access from a failure, an out-of-order event, a client
 * timestamp or an unverified invoice.
 */
export type PaidPeriod={
  subscriptionId:string;
  basePriceId:string;
  periodStart:string;
  periodEnd:string;
  latestInvoiceId:string|null;
  invoiceStatus:"paid"|"open"|"draft"|"uncollectible"|"void"|"unknown";
  customerId:string;
};
export type BillingCycle={
  subscriptionId:string;startMs:number;endMs:number;key:string;periodStart:string;periodEnd:string;
};
const iso=(raw:string)=>{const ms=Date.parse(raw);return Number.isFinite(ms)&&new Date(ms).toISOString()===raw?ms:null;};
export function billingCycle(period:PaidPeriod):BillingCycle {
 if(!/^sub_[A-Za-z0-9]+$/.test(period.subscriptionId)
   ||!/^price_[A-Za-z0-9]+$/.test(period.basePriceId)
   ||!/^cus_[A-Za-z0-9]+$/.test(period.customerId))throw Error("INVALID_STRIPE_IDENTIFIERS");
 const startMs=iso(period.periodStart),endMs=iso(period.periodEnd);
 if(startMs===null||endMs===null||endMs<=startMs||endMs-startMs>370*86400000)
  throw Error("INVALID_SUBSCRIPTION_PERIOD");
 return {subscriptionId:period.subscriptionId,startMs,endMs,
  periodStart:period.periodStart,periodEnd:period.periodEnd,
  key:`${period.subscriptionId}:${period.periodStart}`};
}
export function paidThroughFromVerifiedInvoice(period:PaidPeriod):string|null {
 const cycle=billingCycle(period);
 if(period.invoiceStatus!=="paid"||!period.latestInvoiceId
   ||!/^in_[A-Za-z0-9]+$/.test(period.latestInvoiceId))
  return null;
 return new Date(cycle.endMs).toISOString();
}
export type BillingRecovery={id:string;kind:"upcoming"|"payment_retry"|"expired";sendAt:string;channel:"in_app";};
const minusDays=(ms:number,days:number)=>new Date(ms-days*86400000).toISOString();
/**
 * F03: produce reminders *only as in-app draft tasks*. No emails or external
 * notifications without separate opt-in, template review, provider QA and
 * durable delivery key. Anchored to actual paid period, never calendar month.
 */
export function billingRecoveryDrafts(
  period:PaidPeriod, currentStatus:string,nowMs:number
):BillingRecovery[]{
 const cycle=billingCycle(period);
 if(!Number.isFinite(nowMs))throw Error("INVALID_CLOCK");
 if(nowMs<cycle.startMs-24*3600000)return [];
 const drafts:BillingRecovery[]=[];
 if(currentStatus==="active" && nowMs<cycle.endMs){
  for(const days of [7,1]){
   const due=cycle.endMs-days*86400000;
   if(due>=cycle.startMs&&due>=nowMs)drafts.push({
    id:`${cycle.key}:upcoming:${days}`,kind:"upcoming",sendAt:minusDays(cycle.endMs,days),
    channel:"in_app"
   });
  }
 } else if(["past_due","unpaid"].includes(currentStatus)){
  drafts.push({id:`${cycle.key}:retry`,kind:"payment_retry",
   sendAt:new Date(Math.max(nowMs,cycle.startMs)).toISOString(),channel:"in_app"});
 }
 if(nowMs>=cycle.endMs && currentStatus!=="canceled"){
   drafts.push({id:`${cycle.key}:expired`,kind:"expired",
    sendAt:new Date(nowMs).toISOString(),channel:"in_app"});
 }
 return drafts;
}
/** Separately resolve quota windows using the *trusted invoice period*. */
export function quotaWindowAt(period:PaidPeriod,nowMs:number):{
 key:string;startsAt:string;endsAt:string;active:boolean;
} {
 const cycle=billingCycle(period);
 if(!Number.isFinite(nowMs))throw Error("INVALID_CLOCK");
 return {key:cycle.key,startsAt:cycle.periodStart,endsAt:cycle.periodEnd,
 active:nowMs>=cycle.startMs&&nowMs<cycle.endMs};
}
/** Guard prelaunch stage: test mode must NEVER accidentally fall through to live. */
export function assertBillingSandboxConfig(env:Record<string,string|undefined>):true{
 if(env.GARCILOGA_BILLING_SANDBOX!=="1")throw Error("BILLING_SANDBOX_OFF");
 if(!env.STRIPE_TEST_SECRET_KEY?.startsWith("sk_test_")
   ||!env.STRIPE_TEST_PUBLISHABLE_KEY?.startsWith("pk_test_")
   ||!env.STRIPE_TEST_WEBHOOK_SECRET?.startsWith("whsec_"))
  throw Error("STRIPE_TEST_KEYS_REQUIRED");
 // The isolated app's ordinary Stripe variable names may contain TEST keys.
 // This permits actual Checkout/Webhook integration tests without any Live key.
 if((env.STRIPE_SECRET_KEY && env.STRIPE_SECRET_KEY!==env.STRIPE_TEST_SECRET_KEY)
    ||(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
      && env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!==env.STRIPE_TEST_PUBLISHABLE_KEY)
    ||(env.STRIPE_WEBHOOK_SECRET
      && env.STRIPE_WEBHOOK_SECRET!==env.STRIPE_TEST_WEBHOOK_SECRET))
  throw Error("LIVE_KEYS_NOT_ALLOWED_IN_SANDBOX");
 // Use exact, credential-free Supabase API endpoints. An arbitrary loopback
 // port, path, query or userinfo must not be treated as our disposable QA DB.
 // A remote QA DB requires explicit approval and an HTTPS origin that differs
 // from the configured production project. No cloud write happens here.
 let isolated=false;
 let backend:URL|undefined;
 try {
   backend=new URL(env.SUPABASE_URL??"");
   const clean=(u:URL)=>!u.username&&!u.password&&u.pathname==="/"&&
     !u.search&&!u.hash;
   const loopback=["localhost","127.0.0.1","[::1]"].includes(backend.hostname);
   const local=loopback&&backend.protocol==="http:"&&backend.port==="54321"&&clean(backend);
   let remoteApproved=false;
   // A remote QA project is never trusted without the real, explicit
   // production origin to exclude. Empty/malformed references fail closed.
   if(env.GARCILOGA_ISOLATED_SUPABASE_APPROVED==="1"&&
      env.GARCILOGA_ISOLATED_SUPABASE_URL&&
      env.GARCILOGA_PRODUCTION_SUPABASE_URL){
     const approved=new URL(env.GARCILOGA_ISOLATED_SUPABASE_URL);
     const production=new URL(env.GARCILOGA_PRODUCTION_SUPABASE_URL);
     const validProduction=production.protocol==="https:"&&
       clean(production)&&!["localhost","127.0.0.1","[::1]"].includes(production.hostname);
     remoteApproved=validProduction&&!loopback&&backend.protocol==="https:"&&
       approved.protocol==="https:"&&clean(backend)&&clean(approved)&&
       backend.origin===approved.origin&&backend.origin!==production.origin;
   }
   isolated=local||remoteApproved;
 } catch {isolated=false;}
 if(!isolated||!backend)throw Error("ISOLATED_SUPABASE_REQUIRED");
 if(env.NEXT_PUBLIC_SUPABASE_URL){
   let frontend:URL;
   try{frontend=new URL(env.NEXT_PUBLIC_SUPABASE_URL);}
   catch{throw Error("FRONTEND_SUPABASE_ORIGIN_MISMATCH");}
   if(frontend.href!==backend.href)
     throw Error("FRONTEND_SUPABASE_ORIGIN_MISMATCH");
 }
 return true;
}

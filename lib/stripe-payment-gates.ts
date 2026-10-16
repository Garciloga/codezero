/** Server-side, fail-closed Stripe billing gates. No API keys or customer data in responses. */
export type StripeGateEnv=Record<string,string|undefined>;
export function stripeRuntimeMode(env:StripeGateEnv):'test'|'live'|null{
 const key=env.STRIPE_SECRET_KEY??'';
 const mode=key.startsWith('sk_test_')?'test':key.startsWith('sk_live_')?'live':null;
 if(!mode)return null;
 const production=env.VERCEL_ENV==='production';
 // Never permit a sandbox override to weaken the production deployment boundary.
 if(production&&env.CODEZERO_ENVIRONMENT==='sandbox')return null;
 if((production&&mode!=='live')||(!production&&mode!=='test'))return null;
 return mode;
}
export function stripeTaxReady(env:StripeGateEnv):boolean {
 return env.STRIPE_TAX_ENABLED==='true';
}
export type CheckoutPriceLike={
 id:string;livemode:boolean;active:boolean;currency:string;
 type:string;tax_behavior:string|null;unit_amount:number|null;
 recurring:{interval:string}|null;
};
export function verifiedCheckoutPrice(price:CheckoutPriceLike,expectedId:string,interval:'month'|'year',mode:'test'|'live'):boolean{
 return price.id===expectedId&&price.livemode===(mode==='live')&&price.active===true&&
 price.currency==='mxn'&&price.type==='recurring'&&price.recurring?.interval===interval&&
 price.tax_behavior==='exclusive'&&Number.isSafeInteger(price.unit_amount)&&
 (price.unit_amount??0)>0;
}

/** The public approved monthly plan amount must match the remote Stripe Price. */
export function approvedCheckoutAmount(
 stripeAmount:number|null,approvedMonthlyCents:unknown,interval:'month'|'year'):boolean {
 // Annual has no approved catalog amount yet. A simple feature flag is not evidence of price approval.
 if(interval==='year')return false;
 return Number.isSafeInteger(approvedMonthlyCents)&&Number(approvedMonthlyCents)>0&&
 Number.isSafeInteger(stripeAmount)&&stripeAmount===approvedMonthlyCents;
}

export type StripeTaxRegistration={country:string;status:string;livemode:boolean;
 active_from:number;expires_at:number|null};
export function hasActiveMexicoTaxRegistration(
 registrations:readonly StripeTaxRegistration[],hasMore:boolean,
 mode:'test'|'live',nowEpochSeconds:number):boolean{
 if(!Array.isArray(registrations)||hasMore||registrations.length>100||
 !Number.isFinite(nowEpochSeconds))return false;
 return registrations.some(r=>r.country==='MX'&&r.status==='active'&&
 r.livemode===(mode==='live')&&Number.isFinite(r.active_from)&&
 r.active_from<=nowEpochSeconds&&(r.expires_at===null||
 Number.isFinite(r.expires_at)&&r.expires_at>nowEpochSeconds));
}

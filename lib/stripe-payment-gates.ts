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
 stripeAmount:number|null,approvedMonthlyCents:unknown,interval:'month'|'year',
 annualVerified:boolean):boolean {
 if(interval==='year'&&!annualVerified)return false;
 if(interval==='year')return Number.isSafeInteger(stripeAmount)&&Number(stripeAmount)>0;
 return Number.isSafeInteger(approvedMonthlyCents)&&Number(approvedMonthlyCents)>0&&
 Number.isSafeInteger(stripeAmount)&&stripeAmount===approvedMonthlyCents;
}

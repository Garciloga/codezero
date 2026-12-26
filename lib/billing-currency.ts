export type BillingCurrency = 'mxn' | 'usd';
/** Owner-approved fixed commercial reference: 19.60 MXN/USD, not a market FX feed. */
export const MXN_PER_USD = '19.60';
export function parseBillingCurrency(value: unknown): BillingCurrency | null {
  if (value === undefined || value === null || value === '') return 'mxn';
  return value === 'mxn' || value === 'usd' ? value : null;
}
export function usdCentsFromMxn(mxnCents: number): number {
  if (!Number.isSafeInteger(mxnCents) || mxnCents < 0) throw Error('INVALID_AMOUNT');
  // Integer half-up rounding avoids binary floating-point drift.
  return Number((BigInt(mxnCents) * BigInt(100) + BigInt(980)) / BigInt(1960));
}
/** Stripe Live MXN price, reconciled against Garciloga Enterprise Modular.
 * Starter/Pro retain their legacy, independent pricing.
 */
export const ENTERPRISE_BASE_MONTHLY_PRICE_ID='price_1UYzDR2M1CexOW4yUpUhuXGx';
export const ENTERPRISE_BASE_MONTHLY_CENTS=4000;
export type CompanySeatPlan='starter'|'pro'|'enterprise';

export function monthlyAmount(plan:CompanySeatPlan,currency:BillingCurrency) {
 if(plan==='enterprise'){
  if(currency!=='mxn')throw Error('ENTERPRISE_MXN_ONLY');
  return ENTERPRISE_BASE_MONTHLY_CENTS;
 }
 const mxn=plan==='starter'?24900:69900;
 return currency==='usd'?usdCentsFromMxn(mxn):mxn;
}
export function monthlyPriceId(plan:CompanySeatPlan,currency:BillingCurrency,env:Record<string,string|undefined>=process.env){
 if(plan==='enterprise')return currency==='mxn'?ENTERPRISE_BASE_MONTHLY_PRICE_ID:null;
 return env[`STRIPE_${plan.toUpperCase()}${currency==='usd'?'_USD':''}_PRICE_ID`]?.trim()||null;
}
export function monthlyPriceBinding(id:string,env:Record<string,string|undefined>=process.env){
 const matches=(['mxn','usd'] as const).flatMap(currency=>
  (['starter','pro','enterprise'] as const)
   .filter(plan=>monthlyPriceId(plan,currency,env)===id)
   .map(plan=>({plan,currency,cents:monthlyAmount(plan,currency)})));
 return matches.length===1?matches[0]:null;
}

export function usdBillingConfigured(env: Record<string, string | undefined> = process.env) {
  return env.GARCILOGA_USD_BILLING_ENABLED === '1' && (['starter', 'pro'] as const).every(plan => {
    const id = monthlyPriceId(plan, 'usd', env);
    return id && monthlyPriceBinding(id, env)?.currency === 'usd';
  });
}

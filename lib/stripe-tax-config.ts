/**
 * Stripe Tax for Garciloga Checkouts (non-Talent). Off unless GARCILOGA_STRIPE_TAX_ENABLED=1.
 * Prices are published as totals, so tax is INCLUSIVE: Stripe extracts the tax from the
 * same amount the customer already pays. Prices that are not explicitly inclusive are refused
 * while tax is on, so enabling it can never raise a price or charge tax twice.
 */
type Env=Record<string,string|undefined>;
export function stripeTaxEnabled(env:Env=process.env){return env.GARCILOGA_STRIPE_TAX_ENABLED==='1';}
export function taxCompatiblePrice(price:{tax_behavior?:string|null},env:Env=process.env){return !stripeTaxEnabled(env)||price.tax_behavior==='inclusive';}
/** Extra Checkout parameters; empty while tax is off. customer_update is only valid with an existing customer. */
export function checkoutTaxParams(hasCustomer:boolean,env:Env=process.env){
 if(!stripeTaxEnabled(env))return {};
 return {automatic_tax:{enabled:true},billing_address_collection:'required' as const,tax_id_collection:{enabled:true},
  ...(hasCustomer?{customer_update:{address:'auto' as const,name:'auto' as const}}:{})};
}
export const INCLUSIVE_PRICE_DATA=(env:Env=process.env)=>stripeTaxEnabled(env)?{tax_behavior:'inclusive' as const}:{};

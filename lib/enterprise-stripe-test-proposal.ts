/**
 * Phase 4: Stripe TEST-only annual quote-to-price reconciliation.
 *
 * Deliberately read-only. No live API, no creation of Stripe products,
 * Checkout Sessions, invoices, subscriptions, or entitlements. The existing
 * commercial-billing-server stays in charge of all current customers.
 */
import {quoteEnterpriseProposal,type EnterpriseQuoteRequest} from './enterprise-modular-pricing-proposal.ts';

export type StripeTestPrice = {
 id:string;active:boolean;currency:string;unit_amount:number|null;
 recurring:{interval:string;interval_count?:number|null}|null;
 lookup_key:string|null;livemode:boolean;
};
export type StripePriceReader={
 prices:{list(input:{lookup_keys:string[];active:true;limit:2}):Promise<{data:StripeTestPrice[]}>};
};
export const ENTERPRISE_TEST_CHECKOUT_ENABLED=false as const;
export const ENTERPRISE_PRICE_LOOKUP_PREFIX='gc_enterprise_modular_v1_';

export function assertStripeTestOnly(key:string|undefined):void{
 if(!key||!key.startsWith('sk_test_'))throw Error('ENTERPRISE_TEST_KEY_REQUIRED');
}
export function enterprisePriceLookup(request:EnterpriseQuoteRequest):string{
 const q=quoteEnterpriseProposal(request);
 // Price is per seat per YEAR, not quantity-specific.
 // Additional modules are sorted to ensure stable price lookup.
 const addon=q.moduleKeys.slice().sort().join('_')||'none';
 return ENTERPRISE_PRICE_LOOKUP_PREFIX+q.base+'_'+(q.bundle??'custom')+'_'+addon+'_year';
}
export type ValidatedTestCheckoutPlan={
 kind:'test_checkout_plan';status:'requires_owner_approval';
 stripeMode:'test';currency:'mxn';interval:'year';
 lookupKey:string;priceId:string;quantity:number;annualSeatCents:number;
 expectedAnnualTotalCents:number;
 idempotencyScope:string;createsSession:false;
 requiresCustomerConsent:true;grantsEntitlements:false;
};
/**
 * Verify Stripe TEST year price exactly equals immutable quote amount.
 * A malicious or stale Stripe price cannot silently charge a different sum.
 * This does not initiate a Checkout Session.
 */
export async function validateEnterpriseStripeTestPrice(args:{
 stripe:StripePriceReader;testSecretKey:string|undefined;
 organizationId:string;request:EnterpriseQuoteRequest;
}):Promise<ValidatedTestCheckoutPlan>{
 assertStripeTestOnly(args.testSecretKey);
 if(!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(args.organizationId))throw Error('INVALID_ORGANIZATION_ID');
 const quote=quoteEnterpriseProposal(args.request);
 const lookupKey=enterprisePriceLookup(args.request);
 const {data}=await args.stripe.prices.list({lookup_keys:[lookupKey],active:true,limit:2});
 if(data.length!==1)throw Error('TEST_PRICE_NOT_UNIQUE');
 const price=data[0];
 const annualSeatCents=quote.monthlyPerSeatCents*12;
 if(price.livemode||!price.active||price.lookup_key!==lookupKey||
    price.currency!=='mxn'||price.unit_amount!==annualSeatCents||
    price.recurring?.interval!=='year'||(price.recurring.interval_count??1)!==1)
   throw Error('TEST_PRICE_MISMATCH');
 return {
  kind:'test_checkout_plan',status:'requires_owner_approval',stripeMode:'test',
  currency:'mxn',interval:'year',lookupKey,priceId:price.id,
  quantity:quote.seats,annualSeatCents,
  expectedAnnualTotalCents:quote.annualPrepayCents,
  // Idempotency key for a future confirmed checkout must additionally bind
  // actor, quote revision and a unique request token; this is only a scope.
  idempotencyScope:'enterprise-test:'+args.organizationId+':'+lookupKey+':'+quote.seats,
  createsSession:false,requiresCustomerConsent:true,grantsEntitlements:false
 };
}

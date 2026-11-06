import {workspaceSandboxEnabled} from './workspace-sandbox.ts';
import {quoteEnterpriseProposal,type EnterpriseQuoteRequest,ENTERPRISE_PROPOSAL_VERSION}
 from './enterprise-modular-pricing-proposal.ts';
import {enterprisePriceLookup} from './enterprise-stripe-test-proposal.ts';

/** No public prices, Stripe Live, production DB or entitlements. OFF by default. */
export function enterpriseQaTestPriceProvisioningEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return workspaceSandboxEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED==='1' &&
  env.GARCILOGA_ENTERPRISE_QUOTE_WRITES==='1' &&
  env.GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS==='1' &&
  env.GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS==='1' &&
  env.GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICES_VERIFIED==='1' &&
  env.GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICE_ON_DEMAND==='1' &&
  typeof env.STRIPE_TEST_SECRET_KEY==='string' &&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_') &&
  typeof env.GARCILOGA_ENTERPRISE_STRIPE_TEST_PRODUCT_ID==='string' &&
  /^prod_[A-Za-z0-9]+$/.test(env.GARCILOGA_ENTERPRISE_STRIPE_TEST_PRODUCT_ID);
}

/** Missing price is the ONLY reason to provision: a duplicate must fail closed. */
export function requireMissingEnterpriseQaPrice(count:number):void{
 if(!Number.isSafeInteger(count)||count!==0)throw Error('TEST_PRICE_NOT_UNIQUE');
}
export function enterpriseQaTestAnnualPriceSpec(request:EnterpriseQuoteRequest){
 const quote=quoteEnterpriseProposal(request);
 const annualUnitCents=quote.monthlyPerSeatCents*12;
 if(quote.seats<5||!Number.isSafeInteger(annualUnitCents)||annualUnitCents<=0||
    !Number.isSafeInteger(quote.annualPrepayCents)||
    annualUnitCents*quote.seats!==quote.annualPrepayCents)
  throw Error('TEST_PRICE_AMOUNT_INVALID');
 return {
  lookupKey:enterprisePriceLookup(request),
  annualUnitCents,annualTotalCents:quote.annualPrepayCents,
  seats:quote.seats,proposalVersion:ENTERPRISE_PROPOSAL_VERSION
 };
}

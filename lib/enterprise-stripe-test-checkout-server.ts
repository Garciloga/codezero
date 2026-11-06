import 'server-only';
import Stripe from 'stripe';
import {createHash} from 'node:crypto';
import {enterpriseQuoteCustomerActionsEnabled,readCustomerQuote,requireCustomerQuoteManager} from './enterprise-quote-customer-server';
import {assertStripeTestOnly,validateEnterpriseStripeTestPrice} from './enterprise-stripe-test-proposal.ts';
import {provisionEnterpriseStripeTestPrice} from './enterprise-qa-test-price-provisioning-server';
import {ENTERPRISE_PROPOSAL_VERSION} from './enterprise-modular-pricing-proposal.ts';
import {isUuid} from './workspace-sandbox';
import {reserveEnterpriseTestIntent,bindEnterpriseTestSession} from './enterprise-test-checkout-intent-server';
import {requireEnterpriseNoLegacyDoubleCharge} from './enterprise-modular-legacy-audit-server';

/**
 * Future Stripe TEST Checkout only; opt-in remains OFF by default. No
 * entitlement, webhook processing, Stripe Live or legacy contract updates.
 */
export function enterpriseStripeTestCheckoutEnabled(env:Record<string,string|undefined>=process.env):boolean{
 return enterpriseQuoteCustomerActionsEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS==='1' &&
  env.GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICES_VERIFIED==='1' &&
  typeof env.STRIPE_TEST_SECRET_KEY==='string' &&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_');
}

export async function createEnterpriseStripeTestCheckout(args:{
 organizationId:string;quoteId:string;expectedRevision:number;
 requestKey:string;actorId:string;email:string;origin:string;
}):Promise<{url:string;sessionId:string;liveCharge:false;grantsEntitlements:false}>{
 if(!enterpriseStripeTestCheckoutEnabled())throw Error('TEST_CHECKOUT_DISABLED');
 if(!isUuid(args.organizationId)||!isUuid(args.quoteId)||!isUuid(args.actorId)||
    !isUuid(args.requestKey)||!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<1)
   throw Error('TEST_CHECKOUT_INVALID_IDENTIFIERS');
 const ctx=await requireCustomerQuoteManager(args.organizationId);
 if(ctx.user.id!==args.actorId)throw Error('TEST_CHECKOUT_FORBIDDEN');
 // A new annual Checkout must never overlap an existing contract,
 // paid license or unresolved seat order. This is TEST-only preparation.
 await requireEnterpriseNoLegacyDoubleCharge(args.organizationId);
 const quote=await readCustomerQuote(args.organizationId,args.quoteId);
 if(!quote||quote.state!=='owner_approved'||quote.revision!==args.expectedRevision||
    Date.parse(quote.expiresAt)<=Date.now()||!Number.isFinite(Date.parse(quote.expiresAt)))
   throw Error('TEST_CHECKOUT_QUOTE_NOT_APPROVED');
 if(!args.email||args.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.email))
   throw Error('TEST_CHECKOUT_EMAIL_REQUIRED');
 const url=new URL(args.origin);
 if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname))
   throw Error('TEST_CHECKOUT_UNSAFE_ORIGIN');
 if(url.pathname!=='/'||url.search||url.hash||url.username||url.password)
   throw Error('TEST_CHECKOUT_UNSAFE_ORIGIN');
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 assertStripeTestOnly(key);
 const stripe=new Stripe(key!);
 // Only a missing price may enter the optional, sandbox-scoped provisioning
 // path. Mismatched, duplicated or live prices still fail closed.
 let plan;
 try {
  plan=await validateEnterpriseStripeTestPrice({
   stripe,testSecretKey:key,organizationId:args.organizationId,request:quote.request
  });
 } catch(e) {
  if(!(e instanceof Error)||e.message!=='TEST_PRICE_NOT_UNIQUE')throw e;
  plan=await provisionEnterpriseStripeTestPrice({
   stripe,testSecretKey:key,organizationId:args.organizationId,
   quoteId:args.quoteId,expectedRevision:args.expectedRevision,quote
  });
 }
 if(plan.expectedAnnualTotalCents!==quote.annualPrepayCents||
    plan.quantity!==quote.request.seats||plan.grantsEntitlements!==false)
   throw Error('TEST_CHECKOUT_AMOUNT_MISMATCH');
 const intent=await reserveEnterpriseTestIntent({
  requestKey:args.requestKey,organizationId:args.organizationId,
  quoteId:args.quoteId,quoteRevision:args.expectedRevision,actorId:args.actorId,
  priceId:plan.priceId,seatCount:plan.quantity,expectedAnnualCents:plan.expectedAnnualTotalCents
 });
 if(Date.parse(intent.expiresAt)<=Date.now())throw Error('TEST_CHECKOUT_INTENT_EXPIRED');
 const redirectBase=url.origin+'/teams/'+args.organizationId+'/cotizador-modular';
 const idempotencyKey='garciloga-enterprise-test-'+createHash('sha256').update(
   [args.organizationId,args.quoteId,args.expectedRevision,args.actorId,args.requestKey].join(':')
 ).digest('hex');
 const metadata={
  type:'enterprise_modular_test',organization_id:args.organizationId,
  quote_id:args.quoteId,quote_revision:String(args.expectedRevision),
  annual_total_cents:String(plan.expectedAnnualTotalCents),
  proposal_version:ENTERPRISE_PROPOSAL_VERSION,
  test_request_key:args.requestKey
 };
 const useTaxPreview=process.env.GARCILOGA_ENTERPRISE_STRIPE_TEST_AUTOMATIC_TAX==='1'&&
   process.env.GARCILOGA_ENTERPRISE_TAX_REGISTRATION_VERIFIED==='1';
 const session=intent.checkoutSessionId
  ?await stripe.checkout.sessions.retrieve(intent.checkoutSessionId)
  :await stripe.checkout.sessions.create({
  mode:'subscription',
  // Stripe's current Checkout SDK selects eligible test payment methods.
  // No real charges are possible with the dedicated sk_test_ key.
  customer_email:args.email,
  line_items:[{price:plan.priceId,quantity:plan.quantity}],
  // Optional TEST-only Stripe Tax preview, never enabled by default.
  // Requires a verified tax registration and a billing address from the user.
  ...(useTaxPreview?{
   automatic_tax:{enabled:true},
   billing_address_collection:'required' as const
  }:{}),
  success_url:redirectBase+'?test_checkout=return',
  cancel_url:redirectBase+'?test_checkout=cancelled',
  metadata,
  subscription_data:{metadata},
 },{idempotencyKey});
 if(session.livemode||session.mode!=='subscription'||
    session.metadata?.test_request_key!==args.requestKey||
    session.metadata?.quote_id!==args.quoteId||
    session.metadata?.organization_id!==args.organizationId||
    session.metadata?.quote_revision!==String(args.expectedRevision)||
    session.status!=='open'||!session.url||
    !session.url.startsWith('https://checkout.stripe.com/'))
   throw Error('TEST_CHECKOUT_SESSION_INVALID');
 await bindEnterpriseTestSession({intent,sessionId:session.id});
 return {url:session.url,sessionId:session.id,liveCharge:false,grantsEntitlements:false};
}

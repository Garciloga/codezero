import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {enterpriseStripeTestCheckoutEnabled} from './enterprise-stripe-test-checkout-server';
import {requireCustomerQuoteManager} from './enterprise-quote-customer-server';
import {readEnterpriseTestIntent} from './enterprise-test-checkout-intent-server';
import {
 previewEnterpriseSeatAmendment,requireVerifiedTestSeatAmendmentTerm,
 reviewEnterpriseSeatChangeReadiness
} from './enterprise-modular-contract-amendments.ts';

export function enterpriseTestSeatPreviewEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseStripeTestCheckoutEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_TEST_SEAT_PREVIEW==='1';
}
const id=(value:string|{id:string}|null):string|null=>
 typeof value==='string'?value:value?.id??null;

/**
 * Read-only Stripe TEST proration. No subscription.update / schedule / charge.
 * Requires a signed, persisted TEST paid-invoice receipt from this quote.
 */
export async function previewEnterpriseTestSeatChange(args:{
 organizationId:string;quoteId:string;requestKey?:string;
 actorId:string;requestedSeats:number;
}):Promise<{
 kind:'increase'|'decrease'|'unchanged';effectiveAt:string;
 currentSeats:number;requestedSeats:number;termEndEpochMs:number;
 checkoutRequestKey:string;checkoutSessionId:string;subscriptionId:string;
 stripePriceId:string;quoteRevision:number;
 providerProrationCents:number|null;currency:'mxn';
 requiresCustomerConsent:boolean;requiresOwnerApproval:boolean;
 requiresVerifiedInvoice:boolean;requiresContractReconciliation:boolean;
 readinessBlockers:readonly string[];
 executesBilling:false;grantsEntitlements:false;
}>{
 if(!enterpriseTestSeatPreviewEnabled())throw Error('TEST_SEAT_PREVIEW_DISABLED');
 if(![args.organizationId,args.quoteId,args.actorId].every(isUuid)||
    (args.requestKey!==undefined&&!isUuid(args.requestKey))||
    !Number.isSafeInteger(args.requestedSeats)||args.requestedSeats<5||
    args.requestedSeats>100000)
  throw Error('TEST_SEAT_PREVIEW_INVALID_REQUEST');
 const ctx=await requireCustomerQuoteManager(args.organizationId);
 if(ctx.user.id!==args.actorId)throw Error('TEST_SEAT_PREVIEW_FORBIDDEN');
 // If the browser lost its TEST request token after redirect, reconstruct the
 // only bound Checkout for this quote AND this authenticated manager.
 let requestKey=args.requestKey;
 if(requestKey===undefined){
  const {data:matches,error:lookupError}=await createAdminSupabase()
   .from('enterprise_modular_test_checkout_intents')
   .select('request_key')
   .eq('organization_id',args.organizationId)
   .eq('quote_id',args.quoteId)
   .eq('created_by',args.actorId)
   .not('checkout_session_id','is',null)
   .limit(2);
  if(lookupError||!matches||matches.length!==1)
   throw Error('TEST_SEAT_PREVIEW_INTENT_AMBIGUOUS');
  requestKey=matches[0].request_key;
 }
 if(typeof requestKey!=='string'||!isUuid(requestKey))
  throw Error('TEST_SEAT_PREVIEW_INTENT_MISMATCH');
 const intent=await readEnterpriseTestIntent(requestKey);
 if(!intent||intent.organizationId!==args.organizationId||
    intent.quoteId!==args.quoteId||!intent.checkoutSessionId)
  throw Error('TEST_SEAT_PREVIEW_INTENT_MISMATCH');
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))throw Error('TEST_KEY_REQUIRED');
 const stripe=new Stripe(key);
 const session=await stripe.checkout.sessions.retrieve(intent.checkoutSessionId);
 if(session.livemode||session.status!=='complete'||session.mode!=='subscription'||
    session.metadata?.test_request_key!==requestKey||
    session.metadata?.organization_id!==args.organizationId||
    session.metadata?.quote_id!==args.quoteId)
  throw Error('TEST_SEAT_PREVIEW_SESSION_MISMATCH');
 const subId=id(session.subscription);
 if(!subId||!/^sub_[A-Za-z0-9]+$/.test(subId))
  throw Error('TEST_SEAT_PREVIEW_SUBSCRIPTION_MISSING');
 const {data:receipt,error}=await createAdminSupabase()
  .from('enterprise_modular_test_payment_receipts')
  .select('stripe_event_id,stripe_subscription_id')
  .eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId)
  .eq('checkout_session_id',intent.checkoutSessionId)
  .eq('stripe_subscription_id',subId)
  .eq('quote_revision',intent.quoteRevision)
  .eq('stripe_price_id',intent.priceId)
  .eq('seat_count',intent.seatCount)
  .in('evidence_kind',['paid_test','renewal_paid_test'])
  .limit(1).maybeSingle();
 if(error||!receipt)throw Error('TEST_SEAT_PREVIEW_PAID_RECEIPT_REQUIRED');
 const sub=await stripe.subscriptions.retrieve(subId);
 const item=sub.items.data[0];
 if(sub.livemode||sub.id!==subId||sub.status!=='active'||
    sub.metadata?.type!=='enterprise_modular_test'||
    sub.metadata?.test_request_key!==requestKey||
    sub.metadata?.organization_id!==args.organizationId||
    sub.metadata?.quote_id!==args.quoteId||
    sub.metadata?.quote_revision!==String(intent.quoteRevision)||
    sub.cancel_at_period_end||sub.items.data.length!==1||
    !item||item.price.id!==intent.priceId||
    item.price.currency!=='mxn'||item.price.recurring?.interval!=='year'||
    item.quantity!==intent.seatCount)
  throw Error('TEST_SEAT_PREVIEW_SUBSCRIPTION_MISMATCH');
 // A prior-year receipt cannot unlock a seat-change estimate for an
 // unverified renewed term. Read the current immutable TEST paid-term ledger.
 const currentPeriodEndEpochMs=item.current_period_end*1000;
 if(!Number.isSafeInteger(currentPeriodEndEpochMs)||currentPeriodEndEpochMs<=0||
    currentPeriodEndEpochMs>8640000000000000)
  throw Error('TEST_SEAT_CHANGE_PERIOD_INVALID');
 const {data:paidTerm,error:termError}=await createAdminSupabase()
  .from('enterprise_modular_test_paid_terms')
  .select('paid_through')
  .eq('organization_id',args.organizationId)
  .eq('quote_id',args.quoteId)
  .eq('quote_revision',intent.quoteRevision)
  .eq('checkout_session_id',intent.checkoutSessionId)
  .eq('stripe_subscription_id',subId)
  .eq('stripe_price_id',intent.priceId)
  .eq('seat_count',intent.seatCount)
  .in('evidence_kind',['paid_test','renewal_paid_test'])
  .gte('paid_through',new Date(currentPeriodEndEpochMs).toISOString())
  .order('paid_through',{ascending:false})
  .limit(1).maybeSingle();
 if(termError)throw Error('TEST_SEAT_CHANGE_PAID_TERM_READ_UNAVAILABLE');
 const now=Date.now();
 requireVerifiedTestSeatAmendmentTerm({
  subscriptionStatus:sub.status,cancelAtPeriodEnd:sub.cancel_at_period_end,
  currentPeriodEndEpochMs,
  verifiedPaidThroughEpochMs:paidTerm?Date.parse(String(paidTerm.paid_through)):null,
  nowEpochMs:now
 });
 const plan=previewEnterpriseSeatAmendment({
  term:{
   organizationId:args.organizationId,stripeSubscriptionId:subId,
   seatCount:intent.seatCount,paidThroughEpochMs:currentPeriodEndEpochMs,
   renewalAtEpochMs:currentPeriodEndEpochMs,
   currency:'mxn',billedInterval:'year'
  },
  targetSeatCount:args.requestedSeats,nowEpochMs:now
 });
 let providerProrationCents:number|null=null;
 if(plan.requireStripeProrationPreview){
  const preview=await stripe.invoices.createPreview({
   customer:id(sub.customer)??undefined,
   subscription:subId,
   subscription_details:{
    proration_behavior:'always_invoice',
    items:[{id:item.id,quantity:args.requestedSeats}]
   }
  });
  if(preview.livemode||preview.currency!=='mxn'||
     !Number.isSafeInteger(preview.amount_due)||preview.amount_due<0)
   throw Error('TEST_SEAT_PREVIEW_PROVIDER_INVALID');
  providerProrationCents=preview.amount_due;
 }
 const readiness=reviewEnterpriseSeatChangeReadiness({
  plan,currentPaidPeriodVerified:true,legacyContractsReconciled:false,
  managerConsentVerified:false,ownerApprovalVerified:false,
  providerPreviewCents:providerProrationCents
 });
 return {
  kind:plan.kind,effectiveAt:plan.effectiveAt,
  currentSeats:intent.seatCount,requestedSeats:args.requestedSeats,
  termEndEpochMs:currentPeriodEndEpochMs,
  checkoutRequestKey:requestKey,checkoutSessionId:intent.checkoutSessionId,
  subscriptionId:subId,stripePriceId:intent.priceId,quoteRevision:intent.quoteRevision,
  providerProrationCents,currency:'mxn',
  requiresCustomerConsent:readiness.requiresCustomerConsent,
  requiresOwnerApproval:readiness.requiresOwnerApproval,
  requiresVerifiedInvoice:readiness.requiresVerifiedInvoice,
  requiresContractReconciliation:readiness.requiresContractReconciliation,
  readinessBlockers:readiness.blockers,
  executesBilling:false,grantsEntitlements:false
 };
}

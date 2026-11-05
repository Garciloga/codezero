import 'server-only';
import Stripe from 'stripe';
import {createHash} from 'node:crypto';
import {isUuid} from './workspace-sandbox';
import {requireCustomerQuoteManager} from './enterprise-quote-customer-server';
import {enterpriseStripeTestCheckoutEnabled} from './enterprise-stripe-test-checkout-server';
import {readEnterpriseTestIntent} from './enterprise-test-checkout-intent-server';

/**
 * A customer's explicit TEST-only request to cancel at the end of an already
 * paid subscription period. Never cancels immediately, never refunds and
 * never alters Garciloga production entitlements.
 */
export function enterpriseTestCancellationEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseStripeTestCheckoutEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_TEST_CANCELLATIONS==='1';
}
const reference=(value:string|{id:string}|null):string|null=>
 typeof value==='string'?value:value?.id??null;

export async function scheduleEnterpriseTestCancellation(args:{
 organizationId:string;quoteId:string;requestKey:string;
 actorId:string;
}):Promise<{scheduled:boolean;subscriptionId:string;cancelAtPeriodEnd:boolean;
 grantsEntitlements:false;revokesEntitlements:false;liveCharge:false}>{
 if(!enterpriseTestCancellationEnabled())throw Error('TEST_CANCELLATION_DISABLED');
 if(![args.organizationId,args.quoteId,args.requestKey,args.actorId].every(isUuid))
  throw Error('TEST_CANCELLATION_INVALID_IDS');
 const ctx=await requireCustomerQuoteManager(args.organizationId);
 if(ctx.user.id!==args.actorId)throw Error('TEST_CANCELLATION_FORBIDDEN');
 const intent=await readEnterpriseTestIntent(args.requestKey);
 if(!intent||intent.organizationId!==args.organizationId||
    intent.quoteId!==args.quoteId||!intent.checkoutSessionId)
  throw Error('TEST_CANCELLATION_INTENT_NOT_FOUND');
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))throw Error('TEST_KEY_REQUIRED');
 const stripe=new Stripe(key);
 const session=await stripe.checkout.sessions.retrieve(intent.checkoutSessionId);
 if(session.livemode||session.mode!=='subscription'||session.status!=='complete'||
   session.metadata?.test_request_key!==args.requestKey||
   session.metadata?.organization_id!==args.organizationId||
   session.metadata?.quote_id!==args.quoteId||
   session.metadata?.quote_revision!==String(intent.quoteRevision))
  throw Error('TEST_CANCELLATION_CHECKOUT_MISMATCH');
 const subscriptionId=reference(session.subscription);
 if(!subscriptionId||!/^sub_[A-Za-z0-9]+$/.test(subscriptionId))
  throw Error('TEST_CANCELLATION_SUBSCRIPTION_MISSING');
 const sub=await stripe.subscriptions.retrieve(subscriptionId);
 if(sub.livemode||sub.metadata?.test_request_key!==args.requestKey||
   sub.metadata?.organization_id!==args.organizationId||
   sub.metadata?.quote_id!==args.quoteId||sub.items.data.length!==1||
   sub.items.data[0]?.price.id!==intent.priceId||
   sub.items.data[0]?.quantity!==intent.seatCount)
  throw Error('TEST_CANCELLATION_SUBSCRIPTION_MISMATCH');
 if(sub.status==='canceled')return {
  scheduled:true,subscriptionId,cancelAtPeriodEnd:true,
  grantsEntitlements:false,revokesEntitlements:false,liveCharge:false
 };
 if(sub.cancel_at_period_end)return {
  scheduled:true,subscriptionId,cancelAtPeriodEnd:true,
  grantsEntitlements:false,revokesEntitlements:false,liveCharge:false
 };
 if(sub.status!=='active')throw Error('TEST_CANCELLATION_SUBSCRIPTION_NOT_ACTIVE');
 const idempotencyKey='gc-enterprise-test-cancel-'+createHash('sha256')
  .update([args.organizationId,args.quoteId,args.requestKey,subscriptionId].join(':')).digest('hex');
 const updated=await stripe.subscriptions.update(subscriptionId,
  {cancel_at_period_end:true},{idempotencyKey});
 if(updated.livemode||updated.id!==subscriptionId||!updated.cancel_at_period_end)
  throw Error('TEST_CANCELLATION_NOT_CONFIRMED');
 return {scheduled:true,subscriptionId,cancelAtPeriodEnd:true,
  grantsEntitlements:false,revokesEntitlements:false,liveCharge:false};
}

import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {workspaceSandboxEnabled} from './workspace-sandbox';
import {planEnterpriseQaSubscriptionLookups} from './enterprise-qa-test-subscription-inventory.ts';
import {enterpriseQuoteReviewEnabled,reviewOwnerQueue} from './enterprise-quote-owner-review-server';
import {
 assessEnterpriseQaSeatFixtures,
 type QaSeatFixtureReadiness,type QaTestProviderSubscription,
 type QaAnnualTestPaidTerm
} from './enterprise-qa-seat-readiness-policy.ts';

/** Read-only and founder-only. No Stripe billing APIs other than GET. */
export function enterpriseQaSeatDiagnosticsEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return workspaceSandboxEnabled(env)&&enterpriseQuoteReviewEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_READINESS_REPORT==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_REQUEST_SCHEMA_VERIFIED==='1'&&
  typeof env.STRIPE_TEST_SECRET_KEY==='string'&&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_');
}

export async function readEnterpriseQaSeatDiagnostics():
 Promise<QaSeatFixtureReadiness|null>{
 if(!enterpriseQaSeatDiagnosticsEnabled())return null;
 // The existing founder-only queue uses independent platform-owner checks.
 // Never expose data on a general organization admin route.
 const queue=await reviewOwnerQueue(null);
 if(!queue.ready)throw Error('QA_SEAT_DIAGNOSTICS_OWNER_REQUIRED');
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))throw Error('QA_SEAT_DIAGNOSTICS_TEST_KEY_REQUIRED');
 const stripe=new Stripe(key);
 const now=Date.now();
 const [subscriptionList,priceList,termsResult]=await Promise.all([
  stripe.subscriptions.list({status:'all',limit:100}),
  stripe.prices.list({active:true,currency:'mxn',type:'recurring',limit:100}),
  createAdminSupabase().from('enterprise_modular_test_paid_terms')
   .select('stripe_subscription_id,organization_id,quote_id,quote_revision,stripe_price_id,seat_count,paid_through,stripe_livemode,evidence_kind,stripe_invoice_id')
   .gt('paid_through',new Date(now).toISOString())
   .order('paid_through',{ascending:false}).limit(51)
 ]);
 if(termsResult.error||!termsResult.data)
  throw Error('QA_SEAT_DIAGNOSTICS_PAID_TERM_READ_FAILED');
 const lookupPlan=planEnterpriseQaSubscriptionLookups({
  listedSubscriptionIds:subscriptionList.data.map(s=>s.id),
  signedAnnualSubscriptionIds:termsResult.data.map(t=>t.stripe_subscription_id),
  maximumReads:20
 });
 const lookups=await Promise.allSettled(
  lookupPlan.lookupIds.map(id=>stripe.subscriptions.retrieve(id))
 );
 const failedProviderLookup=lookups.some(x=>x.status==='rejected');
 const supplemental=lookups.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
 const uniqueSubscriptions=new Map(subscriptionList.data.map(s=>[s.id,s]));
 for(const found of supplemental)uniqueSubscriptions.set(found.id,found);
 const providerSubscriptions=[...uniqueSubscriptions.values()];
 const annualPrices=priceList.data.filter(p=>
  p.livemode===false&&p.currency==='mxn'&&p.active&&
  p.recurring?.interval==='year'&&p.unit_amount!==null&&
  Number.isSafeInteger(p.unit_amount)&&p.unit_amount>0);
 const activeAnnualPriceIds=new Set(annualPrices.map(p=>p.id));
 const subscriptions:QaTestProviderSubscription[]=providerSubscriptions.map(s=>{
  const item=s.items.data[0];
  const period=item?.current_period_end;
  const rev=s.metadata?.quote_revision;
  return {
   id:s.id,status:s.status,livemode:s.livemode,
   subscriptionType:s.metadata?.type??null,
   testRequestKey:s.metadata?.test_request_key??null,
   organizationId:s.metadata?.organization_id??null,
   quoteId:s.metadata?.quote_id??null,
   quoteRevision:rev&&/^\d+$/.test(rev)?Number(rev):null,
   priceId:s.items.data.length===1&&item&&
    activeAnnualPriceIds.has(item.price.id)?item.price.id:null,
   currency:item?.price.currency??null,
   recurringInterval:item?.price.recurring?.interval??null,
   seats:s.items.data.length===1?item?.quantity??null:null,
   paidThroughEpochMs:Number.isSafeInteger(period)?period*1000:null
  };
 });
 const paidTerms:QaAnnualTestPaidTerm[]=termsResult.data.map(t=>({
  subscriptionId:t.stripe_subscription_id,
  organizationId:t.organization_id,quoteId:t.quote_id,
  quoteRevision:t.quote_revision,priceId:t.stripe_price_id,
  seats:t.seat_count,paidThroughEpochMs:Date.parse(t.paid_through),
  livemode:t.stripe_livemode,evidenceKind:t.evidence_kind,
  invoiceId:t.stripe_invoice_id
 }));
 const result=assessEnterpriseQaSeatFixtures({
  nowEpochMs:now,annualActiveTestPriceCount:annualPrices.length,
  subscriptions,paidTerms,
  stripeInventoryTruncated:subscriptionList.has_more||priceList.has_more||
   lookupPlan.truncated||failedProviderLookup,
  paidTermsTruncated:termsResult.data.length>50
 });
 return result;
}

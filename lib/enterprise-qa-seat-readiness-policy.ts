/**
 * Read-only QA fixture readiness. A price is NOT a paid subscription,
 * and a subscription without a signed annual term is NOT eligible.
 * Never returns permission to charge, update seats or grant access.
 */
export type QaTestProviderSubscription={
 id:string;status:string;livemode:boolean;subscriptionType:string|null;
 testRequestKey:string|null;organizationId:string|null;quoteId:string|null;
 quoteRevision:number|null;priceId:string|null;currency:string|null;
 recurringInterval:string|null;seats:number|null;paidThroughEpochMs:number|null;
};
export type QaAnnualTestPaidTerm={
 subscriptionId:string;organizationId:string;quoteId:string;
 quoteRevision:number;priceId:string;seats:number;
 paidThroughEpochMs:number;livemode:boolean;
 evidenceKind:string;invoiceId:string;
};
export type QaSeatFixtureReadiness={
 status:'eligible_paid_annual_found'|'missing_paid_annual_fixture'|'incomplete_inventory';
 activeAnnualTestPrices:number;
 paidAnnualTerms:number;
 matchingAnnualSubscriptions:number;
 eligibleFoundations:number;
 blockers:readonly string[];
 readOnly:true;allowsTestMutation:false;grantsEntitlements:false;
 certifiesLiveBilling:false;
};
const provider=(s:string,prefix:string)=>new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(s);
const uuid=(x:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
export function assessEnterpriseQaSeatFixtures(args:{
 nowEpochMs:number;annualActiveTestPriceCount:number;
 subscriptions:readonly QaTestProviderSubscription[];
 paidTerms:readonly QaAnnualTestPaidTerm[];
 stripeInventoryTruncated:boolean;paidTermsTruncated:boolean;
}):QaSeatFixtureReadiness{
 if(!Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0||
    !Number.isSafeInteger(args.annualActiveTestPriceCount)||
    args.annualActiveTestPriceCount<0)
  throw Error('QA_FIXTURE_INVALID_INPUT');
 const eligibleProvider=args.subscriptions.filter(s=>
  provider(s.id,'sub_')&&s.livemode===false&&s.status==='active'&&
  s.subscriptionType==='enterprise_modular_test'&&
  !!s.testRequestKey&&uuid(s.testRequestKey)&&
  !!s.organizationId&&uuid(s.organizationId)&&
  !!s.quoteId&&uuid(s.quoteId)&&
  Number.isSafeInteger(s.quoteRevision)&&s.quoteRevision!==null&&s.quoteRevision>=1&&
  !!s.priceId&&provider(s.priceId,'price_')&&
  s.currency==='mxn'&&s.recurringInterval==='year'&&
  Number.isSafeInteger(s.seats)&&s.seats!==null&&s.seats>=5&&
  Number.isSafeInteger(s.paidThroughEpochMs)&&
  s.paidThroughEpochMs!==null&&s.paidThroughEpochMs>args.nowEpochMs);
 const eligibleTerms=args.paidTerms.filter(t=>
  provider(t.subscriptionId,'sub_')&&uuid(t.organizationId)&&
  uuid(t.quoteId)&&Number.isSafeInteger(t.quoteRevision)&&
  t.quoteRevision>=1&&provider(t.priceId,'price_')&&
  Number.isSafeInteger(t.seats)&&t.seats>=5&&
  Number.isSafeInteger(t.paidThroughEpochMs)&&
  t.paidThroughEpochMs>args.nowEpochMs&&
  t.livemode===false&&provider(t.invoiceId,'in_')&&
  ['paid_test','renewal_paid_test'].includes(t.evidenceKind));
 const matches=eligibleProvider.filter(s=>eligibleTerms.some(t=>
  t.subscriptionId===s.id&&t.organizationId===s.organizationId&&
  t.quoteId===s.quoteId&&t.quoteRevision===s.quoteRevision&&
  t.priceId===s.priceId&&t.seats===s.seats&&
  s.paidThroughEpochMs!==null&&t.paidThroughEpochMs>=s.paidThroughEpochMs));
 const blockers:string[]=[];
 if(args.stripeInventoryTruncated||args.paidTermsTruncated)
  blockers.push('QA_FIXTURE_INVENTORY_INCOMPLETE');
 if(args.annualActiveTestPriceCount===0)
  blockers.push('QA_ANNUAL_MXN_TEST_PRICE_MISSING');
 if(!eligibleProvider.length)
  blockers.push('QA_ANNUAL_ENTERPRISE_TEST_SUBSCRIPTION_MISSING');
 if(!eligibleTerms.length)
  blockers.push('QA_SIGNED_PAID_ANNUAL_TERM_MISSING');
 if(eligibleProvider.length&&eligibleTerms.length&&!matches.length)
  blockers.push('QA_PROVIDER_AND_LEDGER_NOT_RECONCILED');
 return {
  status:args.stripeInventoryTruncated||args.paidTermsTruncated?
   'incomplete_inventory':
   matches.length?'eligible_paid_annual_found':'missing_paid_annual_fixture',
  activeAnnualTestPrices:args.annualActiveTestPriceCount,
  paidAnnualTerms:eligibleTerms.length,
  matchingAnnualSubscriptions:eligibleProvider.length,
  eligibleFoundations:matches.length,
  blockers,readOnly:true,allowsTestMutation:false,
  grantsEntitlements:false,certifiesLiveBilling:false
 };
}

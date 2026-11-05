/**
 * Enterprise Modular QA renewal and dunning review (read-only).
 *
 * Immutable TEST receipts are evidence, not a provider subscription snapshot
 * and never a source of Live entitlements. This policy is advisory only:
 * even an expired paid term must not suspend or revoke an existing customer.
 * A proposed grace window is for manual owner review, NOT an extension of
 * contract or access.
 */
export type RenewalPaidEvidence={
 eventId:string;
 invoiceId:string;
 subscriptionId:string;
 paidThrough:string;
};
export type RenewalEventEvidence={
 eventId:string;
 invoiceId:string|null;
 subscriptionId:string;
 evidence:'checkout_observed'|'paid_test'|'renewal_paid_test'|
  'payment_failed_test'|'cancellation_scheduled_test'|
  'cancellation_reversed_test'|'canceled_test';
 eventCreatedAt:string;
};
export type RenewalReviewState=
 'no_verified_payment'|'paid_period_current'|
 'paid_period_expired'|'conflicting_evidence';
export type RenewalReviewResult={
 state:RenewalReviewState;
 paidThrough:string|null;
 lastPaidInvoiceId:string|null;
 latestSubscriptionId:string|null;
 unresolvedFailedInvoices:readonly string[];
 reasons:readonly string[];
 proposedGraceReviewUntil:string|null;
 requiresOwnerReview:boolean;
 grantsEntitlements:false;
 suspendsEntitlements:false;
 revokesEntitlements:false;
 updatesSubscription:false;
};
const validId=(value:string,prefix:string)=>new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(value);
const eventTime=(value:string)=>{
 // PostgreSQL TIMESTAMPTZ may include +00:00 and microseconds, whereas
 // Stripe receipt writes commonly use Z. Accept both but never local dates.
 const iso=/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,6})?(?:Z|[+-]\\d{2}:\\d{2})$/;
 const epoch=typeof value==='string'&&iso.test(value)?Date.parse(value):NaN;
 if(!Number.isSafeInteger(epoch)||epoch<=0)
  throw Error('RENEWAL_EVIDENCE_INVALID_DATE');
 return epoch;
};
/**
 * A bounded candidate for discussion with Direction, not an approved grace
 * policy. Zero is the default; changing it cannot change any billing rights.
 */
export function reviewEnterpriseQaRenewal(args:{
 nowEpochMs:number;
 paidTerms:readonly RenewalPaidEvidence[];
 events:readonly RenewalEventEvidence[];
 timelineTruncated:boolean;
 proposedGraceReviewDays?:number;
}):RenewalReviewResult{
 const {nowEpochMs,paidTerms,events,timelineTruncated}=args;
 const graceDays=args.proposedGraceReviewDays??0;
 if(!Number.isSafeInteger(nowEpochMs)||nowEpochMs<=0||
    !Number.isSafeInteger(graceDays)||graceDays<0||graceDays>30||
    !Array.isArray(paidTerms)||!Array.isArray(events)||
    typeof timelineTruncated!=='boolean')
  throw Error('RENEWAL_REVIEW_INVALID_INPUT');
 const subscriptionIds=new Set<string>();
 const eventIds=new Set<string>();
 const invoices=new Map<string,string>();
 const preparedEvents=events.map(e=>{
  if(!validId(e.eventId,'evt_')||!validId(e.subscriptionId,'sub_')||
     (e.invoiceId!==null&&!validId(e.invoiceId,'in_'))||
     !['checkout_observed','paid_test','renewal_paid_test',
       'payment_failed_test','cancellation_scheduled_test',
       'cancellation_reversed_test','canceled_test'].includes(e.evidence)||
     eventIds.has(e.eventId))
   throw Error('RENEWAL_REVIEW_INVALID_EVENT');
  eventIds.add(e.eventId);
  subscriptionIds.add(e.subscriptionId);
  if(['paid_test','renewal_paid_test','payment_failed_test'].includes(e.evidence) &&
     e.invoiceId===null)throw Error('RENEWAL_REVIEW_INVOICE_REQUIRED');
  if((e.evidence==='paid_test'||e.evidence==='renewal_paid_test')&&e.invoiceId){
   const previous=invoices.get(e.invoiceId);
   if(previous&&previous!==e.eventId)throw Error('RENEWAL_REVIEW_DUPLICATE_PAID_INVOICE');
   invoices.set(e.invoiceId,e.eventId);
  }
  return {...e,createdEpochMs:eventTime(e.eventCreatedAt)};
 });
 const preparedTerms=paidTerms.map(term=>{
  if(!validId(term.eventId,'evt_')||!validId(term.invoiceId,'in_')||
     !validId(term.subscriptionId,'sub_'))
    throw Error('RENEWAL_REVIEW_INVALID_TERM');
  subscriptionIds.add(term.subscriptionId);
  return {...term,endEpochMs:eventTime(term.paidThrough)};
 });
 const reasons:string[]=[];
 if(timelineTruncated)reasons.push('TIMELINE_TRUNCATED');
 if(subscriptionIds.size>1)reasons.push('MULTIPLE_SUBSCRIPTIONS_REQUIRE_RECONCILIATION');
 if(preparedTerms.length>0&&
    preparedTerms.some(term=>!preparedEvents.some(e=>
     e.eventId===term.eventId&&e.invoiceId===term.invoiceId&&
     e.subscriptionId===term.subscriptionId&&
     (e.evidence==='paid_test'||e.evidence==='renewal_paid_test'))))
  reasons.push('PAID_TERM_RECEIPT_NOT_IN_REVIEW_WINDOW');
 const terms=[...preparedTerms].sort((a,b)=>
  b.endEpochMs-a.endEpochMs||a.eventId.localeCompare(b.eventId));
 const latest=terms[0]??null;
 if(latest && terms.some(term=>term.endEpochMs===latest.endEpochMs&&
    term.invoiceId!==latest.invoiceId))
  reasons.push('COMPETING_PAID_TERMS');
 const latestPaidEvent=latest?preparedEvents.find(e=>e.eventId===latest.eventId):null;
 const failed=preparedEvents.filter(e=>e.evidence==='payment_failed_test'&&e.invoiceId)
  .filter(e=>!latest||e.subscriptionId===latest.subscriptionId)
  .filter(e=>!latestPaidEvent||e.createdEpochMs>=latestPaidEvent.createdEpochMs)
  .map(e=>e.invoiceId as string);
 const unresolvedFailedInvoices=[...new Set(failed)].sort();
 if(unresolvedFailedInvoices.length)reasons.push('FAILED_PAYMENT_REQUIRES_OWNER_REVIEW');
 if(preparedEvents.some(e=>e.evidence==='canceled_test'))
  reasons.push('CANCELLATION_OBSERVED_VERIFY_PROVIDER');
 const conflicted=reasons.includes('MULTIPLE_SUBSCRIPTIONS_REQUIRE_RECONCILIATION')||
  reasons.includes('COMPETING_PAID_TERMS')||
  reasons.includes('PAID_TERM_RECEIPT_NOT_IN_REVIEW_WINDOW');
 const state:RenewalReviewState=conflicted?'conflicting_evidence':
  !latest?'no_verified_payment':
  latest.endEpochMs>nowEpochMs?'paid_period_current':'paid_period_expired';
 if(!latest)reasons.push('NO_VERIFIED_PAID_ANNUAL_TERM');
 if(latest&&latest.endEpochMs<=nowEpochMs)reasons.push('PAID_PERIOD_EXPIRED_REVIEW');
 let proposedGraceReviewUntil:string|null=null;
 if(latest&&graceDays>0){
  const cutoff=latest.endEpochMs+graceDays*86400000;
  if(Number.isSafeInteger(cutoff)&&cutoff<=8640000000000000)
   proposedGraceReviewUntil=new Date(cutoff).toISOString();
 }
 return {
  state,paidThrough:latest?.paidThrough??null,
  lastPaidInvoiceId:latest?.invoiceId??null,
  latestSubscriptionId:latest?.subscriptionId??null,
  unresolvedFailedInvoices,reasons,
  proposedGraceReviewUntil,
  requiresOwnerReview:state!=='paid_period_current'||reasons.length>0,
  grantsEntitlements:false,suspendsEntitlements:false,
  revokesEntitlements:false,updatesSubscription:false
 };
}

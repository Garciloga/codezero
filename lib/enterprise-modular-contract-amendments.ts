/**
 * Annual enterprise change and refund planning. NO Stripe mutations.
 * Changing seats is a new commercial act requiring customer consent,
 * owner review, provider tax & proration preview, and an immutable history.
 */
export type ExistingAnnualTerm={
 organizationId:string;
 stripeSubscriptionId:string;
 seatCount:number;
 paidThroughEpochMs:number;
 renewalAtEpochMs:number;
 currency:'mxn';
 billedInterval:'year';
};
export type AnnualChangePlan={
 kind:'increase'|'decrease'|'unchanged';
 fromSeats:number;
 toSeats:number;
 effectiveAt:'after_stripe_paid_confirmation'|'period_end'|'none';
 requireStripeProrationPreview:boolean;
 requireCustomerConsent:boolean;
 requireOwnerApproval:boolean;
 permitRefundAutomatically:false;
 prorationCents:null;
 autoApplies:false;
};
export type RefundReviewPlan={
 eligibleForManualReview:boolean;
 reasons:readonly string[];
 estimatedRefundCents:null;
 requiresOwnerApproval:true;
 canAutomaticallyRefund:false;
 touchesLiveBilling:false;
};
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
const validTerm=(term:ExistingAnnualTerm,now:number)=>{
 if(!uuid(term.organizationId)||!/^sub_[A-Za-z0-9]+$/.test(term.stripeSubscriptionId)||
    term.currency!=='mxn'||term.billedInterval!=='year'||
    !Number.isSafeInteger(term.seatCount)||term.seatCount<5||
    !Number.isSafeInteger(term.paidThroughEpochMs)||term.paidThroughEpochMs<=now||
    !Number.isSafeInteger(term.renewalAtEpochMs)||term.renewalAtEpochMs<=now)
  throw Error('INVALID_VERIFIED_ANNUAL_TERM');
};
export function previewEnterpriseSeatAmendment(args:{
 term:ExistingAnnualTerm;targetSeatCount:number;nowEpochMs:number;
}):AnnualChangePlan{
 if(!Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0)
  throw Error('AMENDMENT_INVALID_TIME');
 validTerm(args.term,args.nowEpochMs);
 const {seatCount}=args.term;
 const to=args.targetSeatCount;
 if(!Number.isSafeInteger(to)||to<5||to>100000)
  throw Error('AMENDMENT_INVALID_SEATS');
 if(to===seatCount)return {
  kind:'unchanged',fromSeats:seatCount,toSeats:to,effectiveAt:'none',
  requireStripeProrationPreview:false,requireCustomerConsent:false,
  requireOwnerApproval:false,permitRefundAutomatically:false,
  prorationCents:null,autoApplies:false
 };
 if(to>seatCount)return {
  kind:'increase',fromSeats:seatCount,toSeats:to,effectiveAt:'after_stripe_paid_confirmation',
  requireStripeProrationPreview:true,requireCustomerConsent:true,
  requireOwnerApproval:true,permitRefundAutomatically:false,
  prorationCents:null,autoApplies:false
 };
 return {
  kind:'decrease',fromSeats:seatCount,toSeats:to,effectiveAt:'period_end',
  requireStripeProrationPreview:false,requireCustomerConsent:true,
  requireOwnerApproval:true,permitRefundAutomatically:false,
  prorationCents:null,autoApplies:false
 };
}

export function reviewEnterpriseRefund(args:{
 invoiceId:string|null;
 invoicePaid:boolean;
 originalChargeCents:number;
 requestedRefundCents:number;
 subscriptionOwnedByOrganization:boolean;
 ownerApproved:boolean;
 disputeOpen:boolean;
}):RefundReviewPlan{
 const reasons:string[]=[];
 if(!args.invoiceId||!/^in_[A-Za-z0-9]+$/.test(args.invoiceId))reasons.push('INVOICE_NOT_VERIFIED');
 if(!args.invoicePaid)reasons.push('NO_CONFIRMED_PAID_INVOICE');
 if(!Number.isSafeInteger(args.originalChargeCents)||args.originalChargeCents<=0||
    !Number.isSafeInteger(args.requestedRefundCents)||args.requestedRefundCents<=0||
    args.requestedRefundCents>args.originalChargeCents)reasons.push('INVALID_REFUND_AMOUNT');
 if(!args.subscriptionOwnedByOrganization)reasons.push('TENANT_OWNERSHIP_UNVERIFIED');
 if(!args.ownerApproved)reasons.push('OWNER_APPROVAL_REQUIRED');
 if(args.disputeOpen)reasons.push('OPEN_DISPUTE_REQUIRES_REVIEW');
 return {
  eligibleForManualReview:reasons.length===0,reasons,
  estimatedRefundCents:null,requiresOwnerApproval:true,
  canAutomaticallyRefund:false,touchesLiveBilling:false
 };
}

/**
 * QA cancellation may be scheduled only when an immutable TEST paid term
 * covers the current provider period. A receipt for an earlier annual term
 * does not prove that the most recent renewal was paid.
 *
 * Pure policy: it never changes Stripe or customer entitlements.
 */
export function requireVerifiedTestCancellationTerm(args:{
 subscriptionStatus:string;
 cancelAtPeriodEnd:boolean;
 currentPeriodEndEpochMs:number;
 verifiedPaidThroughEpochMs:number|null;
 nowEpochMs:number;
}):'already_scheduled'|'can_schedule'{
 if(!Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0)
  throw Error('TEST_CANCELLATION_INVALID_TIME');
 if(args.subscriptionStatus!=='active')
  throw Error('TEST_CANCELLATION_SUBSCRIPTION_NOT_ACTIVE');
 if(!Number.isSafeInteger(args.currentPeriodEndEpochMs)||
    args.currentPeriodEndEpochMs<=args.nowEpochMs)
  throw Error('TEST_CANCELLATION_PAID_PERIOD_EXPIRED');
 if(args.verifiedPaidThroughEpochMs===null||
    !Number.isSafeInteger(args.verifiedPaidThroughEpochMs)||
    args.verifiedPaidThroughEpochMs<args.currentPeriodEndEpochMs)
  throw Error('TEST_CANCELLATION_PAID_TERM_REQUIRED');
 return args.cancelAtPeriodEnd?'already_scheduled':'can_schedule';
}

/**
 * Fail-closed policy for a TEST seat-change preview. A signed paid receipt
 * from a previous annual period is not enough. This function cannot change
 * a subscription, create a charge or grant a paid license.
 */
export function requireVerifiedTestSeatAmendmentTerm(args:{
 subscriptionStatus:string;
 cancelAtPeriodEnd:boolean;
 currentPeriodEndEpochMs:number;
 verifiedPaidThroughEpochMs:number|null;
 nowEpochMs:number;
}):void{
 if(!Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0)
  throw Error('TEST_SEAT_CHANGE_INVALID_TIME');
 if(args.subscriptionStatus!=='active'||args.cancelAtPeriodEnd)
  throw Error('TEST_SEAT_CHANGE_INACTIVE_SUBSCRIPTION');
 if(!Number.isSafeInteger(args.currentPeriodEndEpochMs)||
    args.currentPeriodEndEpochMs<=args.nowEpochMs||
    args.currentPeriodEndEpochMs>8640000000000000)
  throw Error('TEST_SEAT_CHANGE_PERIOD_INVALID');
 if(args.verifiedPaidThroughEpochMs===null||
    !Number.isSafeInteger(args.verifiedPaidThroughEpochMs)||
    args.verifiedPaidThroughEpochMs<args.currentPeriodEndEpochMs)
  throw Error('TEST_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED');
}

export type EnterpriseSeatChangeReadiness={
 kind:'increase'|'decrease'|'unchanged';
 requestedSeats:number;
 currentSeats:number;
 effectiveAt:'after_stripe_paid_confirmation'|'period_end'|'none';
 suggestedProrationCents:number|null;
 requiresFreshProviderQuote:boolean;
 requiresCustomerConsent:boolean;
 requiresOwnerApproval:boolean;
 requiresVerifiedInvoice:boolean;
 requiresContractReconciliation:boolean;
 blockers:readonly string[];
 createsOrder:false;
 mutatesSubscription:false;
 grantsEntitlements:false;
};

/**
 * A reviewed proposal (not an execution authorization). Amounts from Stripe
 * are non-binding estimates; approval is always tied to a fresh quote and
 * invoice, not the value returned here. No existing paid plan is replaced.
 */
export function reviewEnterpriseSeatChangeReadiness(args:{
 plan:AnnualChangePlan;
 currentPaidPeriodVerified:boolean;
 legacyContractsReconciled:boolean;
 managerConsentVerified:boolean;
 ownerApprovalVerified:boolean;
 providerPreviewCents:number|null;
}):EnterpriseSeatChangeReadiness{
 const {plan}=args;
 // Reject unknown / spoofed flags, including misleading plural names.
 const expectedKeys=new Set([
  'kind','fromSeats','toSeats','effectiveAt','requireStripeProrationPreview',
  'requireCustomerConsent','requireOwnerApproval','permitRefundAutomatically',
  'prorationCents','autoApplies'
 ]);
 if(Object.keys(plan).length!==expectedKeys.size||
    Object.keys(plan).some(k=>!expectedKeys.has(k)))
  throw Error('SEAT_CHANGE_PLAN_INVALID');
 // Independent fail-closed consent gate for user-supplied/mutated previews.
 // This remains in place even if a later pricing-policy refactor changes
 // how plan shapes are generated.
 if(plan.kind==='increase'&&
    (plan.requireCustomerConsent!==true||plan.requireOwnerApproval!==true||
     plan.requireStripeProrationPreview!==true))
  throw Error('SEAT_CHANGE_PLAN_INVALID');
 if(plan.kind==='decrease'&&
    (plan.requireCustomerConsent!==true||plan.requireOwnerApproval!==true||
     plan.requireStripeProrationPreview!==false))
  throw Error('SEAT_CHANGE_PLAN_INVALID');
 if(!Number.isSafeInteger(plan.fromSeats)||plan.fromSeats<5||
    !Number.isSafeInteger(plan.toSeats)||plan.toSeats<5||
    plan.toSeats>100000||
    !['increase','decrease','unchanged'].includes(plan.kind)||
    (plan.kind==='increase'&&plan.toSeats<=plan.fromSeats)||
    (plan.kind==='decrease'&&plan.toSeats>=plan.fromSeats)||
    (plan.kind==='unchanged'&&plan.toSeats!==plan.fromSeats)||
    plan.autoApplies!==false||plan.permitRefundAutomatically!==false||
    plan.prorationCents!==null||
    (plan.kind==='increase'&&(
      plan.effectiveAt!=='after_stripe_paid_confirmation'||
      plan.requireStripeProrationPreview!==true||
      plan.requireCustomerConsent!==true||plan.requireOwnerApproval!==true))||
    (plan.kind==='decrease'&&(
      plan.effectiveAt!=='period_end'||
      plan.requireStripeProrationPreview!==false||
      plan.requireCustomerConsent!==true||plan.requireOwnerApproval!==true))||
    (plan.kind==='unchanged'&&(
      plan.effectiveAt!=='none'||plan.requireStripeProrationPreview!==false||
      plan.requireCustomerConsent!==false||plan.requireOwnerApproval!==false)))
  throw Error('SEAT_CHANGE_PLAN_INVALID');
 const amount=args.providerPreviewCents;
 if(amount!==null&&(!Number.isSafeInteger(amount)||amount<0))
  throw Error('SEAT_CHANGE_PROVIDER_ESTIMATE_INVALID');
 if(plan.kind!=='increase'&&amount!==null)
  throw Error('SEAT_CHANGE_UNEXPECTED_PRORATION');
 const blockers:string[]=[];
 if(!args.currentPaidPeriodVerified)blockers.push('CURRENT_PAID_PERIOD_UNVERIFIED');
 if(!args.legacyContractsReconciled)blockers.push('LEGACY_CONTRACT_RECONCILIATION_REQUIRED');
 if(plan.kind!=='unchanged'){
  if(!args.managerConsentVerified)blockers.push('CUSTOMER_CONSENT_REQUIRED');
  if(!args.ownerApprovalVerified)blockers.push('OWNER_APPROVAL_REQUIRED');
 }
 if(plan.kind==='increase'&&amount===null)
  blockers.push('FRESH_PROVIDER_PRORATION_REQUIRED');
 // Deliberately no "canApply" status: a separate verified paid invoice
 // and a certified production write path must still be developed.
 return {
  kind:plan.kind,currentSeats:plan.fromSeats,requestedSeats:plan.toSeats,
  effectiveAt:plan.effectiveAt,suggestedProrationCents:amount,
  requiresFreshProviderQuote:plan.kind==='increase',
  requiresCustomerConsent:plan.kind!=='unchanged',
  requiresOwnerApproval:plan.kind!=='unchanged',
  requiresVerifiedInvoice:plan.kind==='increase',
  requiresContractReconciliation:true,
  blockers,createsOrder:false,mutatesSubscription:false,grantsEntitlements:false
 };
}

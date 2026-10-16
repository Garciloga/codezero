import {BASE_PRICES} from '../modular-offers.ts';
import {MINIMUM_TEAM_SEATS,validSeatQuantity} from '../seat-policy.ts';

/**
 * Billing-only planner for future seat reductions. This is NOT a Stripe mutation.
 * The caller must authorize the organization administrator, normalize HR events,
 * serialize changes and persist a unique request ID transactionally before using
 * the result. Never process untrusted HR payloads as a billing instruction.
 */
export type PaidTeamPlan='starter'|'pro';
export type RenewalSeatRequest={
 organizationId:string;
 subscriptionId:string;
 requestId:string;
 plan:PaidTeamPlan;
 contractedSeats:number;
 occupiedSeats:number;
 requestedSeats:number;
 currentRenewalAt:string;
 snapshotVerifiedAt:string;
 nextUnfinalizedRenewalAt?:string|null;
 upcomingInvoiceFinalized:boolean;
 paymentPending?:boolean;
};

export type TaxTreatment={taxRateBps?:number|null};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUB_ID=/^sub_[A-Za-z0-9_]+$/;
const ISO_UTC=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
function timestamp(raw:string){
 if(typeof raw!=='string'||!ISO_UTC.test(raw)||!Number.isFinite(Date.parse(raw)))throw Error('INVALID_RENEWAL_DATE');
 const normalized=new Date(raw).toISOString();
 if(raw!==normalized&&raw!==normalized.replace(/\.000Z$/,'Z'))throw Error('INVALID_RENEWAL_DATE');
 return Date.parse(raw);
}
function assertSafeCents(value:number){if(!Number.isSafeInteger(value)||value<0)throw Error('UNSAFE_AMOUNT');return value;}
function validPlan(plan:unknown):asserts plan is PaidTeamPlan{
 if(plan!=='starter'&&plan!=='pro')throw Error('UNSUPPORTED_TEAM_PLAN');
}
export function quoteTeamSeats(plan:PaidTeamPlan,seats:number,tax:TaxTreatment={}){
 validPlan(plan);
 if(!validSeatQuantity(seats))throw Error('INVALID_TEAM_SEATS');
 const subtotalCents=assertSafeCents(BASE_PRICES[plan]*seats);
 const rate=tax.taxRateBps;
 if(rate===undefined||rate===null)return {subtotalCents,taxCents:null,totalCents:null,currency:'mxn' as const,requiresTaxResolution:true};
 if(!Number.isSafeInteger(rate)||rate<0||rate>10000)throw Error('INVALID_TAX_RATE');
 const taxCents=assertSafeCents(Math.round(subtotalCents*rate/10000));
 return {subtotalCents,taxCents,totalCents:assertSafeCents(subtotalCents+taxCents),currency:'mxn' as const,requiresTaxResolution:false};
}
export function estimateInternalEvaluationCost(completedEvaluations:number){
 if(!Number.isSafeInteger(completedEvaluations)||completedEvaluations<0||completedEvaluations>1000000)throw Error('INVALID_EVALUATION_COUNT');
 return {costCents:completedEvaluations*500,currency:'mxn' as const,chargeCustomer:false,unitCostCents:500};
}
export function planSeatReductionAtRenewal(request:RenewalSeatRequest,tax:TaxTreatment={}){
 if(!UUID.test(request.organizationId)||!UUID.test(request.requestId)||!SUB_ID.test(request.subscriptionId))throw Error('INVALID_BILLING_REFERENCE');
 validPlan(request.plan);
 if(!validSeatQuantity(request.contractedSeats)||!Number.isSafeInteger(request.occupiedSeats)||request.occupiedSeats<0||request.occupiedSeats>request.contractedSeats)throw Error('INVALID_SEAT_SNAPSHOT');
 if(!Number.isSafeInteger(request.requestedSeats)||request.requestedSeats<MINIMUM_TEAM_SEATS)throw Error('BELOW_CONTRACTUAL_MINIMUM');
 if(request.requestedSeats>request.contractedSeats)throw Error('INCREASE_REQUIRES_SEPARATE_FLOW');
 if(request.requestedSeats<request.occupiedSeats)throw Error('SEATS_BELOW_OCCUPANCY');
 if(request.paymentPending)throw Error('PAYMENT_PENDING_REQUIRES_RECONCILIATION');
 const verifiedAt=timestamp(request.snapshotVerifiedAt);
 const renewal=timestamp(request.currentRenewalAt);
 let effective=renewal;
 if(request.upcomingInvoiceFinalized){
  if(!request.nextUnfinalizedRenewalAt)throw Error('NEXT_ELIGIBLE_RENEWAL_REQUIRED');
  effective=timestamp(request.nextUnfinalizedRenewalAt);
  if(effective<=renewal)throw Error('NEXT_RENEWAL_NOT_AFTER_FINALIZED');
 }
 if(effective<=verifiedAt)throw Error('RENEWAL_NOT_FUTURE');
 if(request.requestedSeats===request.contractedSeats)return {kind:'no_change' as const,subscriptionId:request.subscriptionId,organizationId:request.organizationId,requestId:request.requestId,applyStripe:false};
 const current=quoteTeamSeats(request.plan,request.contractedSeats,tax);
 const next=quoteTeamSeats(request.plan,request.requestedSeats,tax);
 return {
  kind:'pending_seat_reduction' as const,
  organizationId:request.organizationId,
  subscriptionId:request.subscriptionId,
  requestId:request.requestId,
  effectiveAt:new Date(effective).toISOString(),
  currentSeats:request.contractedSeats,
  nextSeats:request.requestedSeats,
  seatsReleased:request.contractedSeats-request.requestedSeats,
  current,
  next,
  monthlyBaseSavingsCents:current.subtotalCents-next.subtotalCents,
  currentPeriodRefundCents:0,
  prorationBehavior:'none' as const,
  applyStripe:false as const,
  requiresPersistedIdempotency:true as const,
  requiresServerAuthorization:true as const,
 };
}

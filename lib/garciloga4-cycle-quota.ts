/**
 * Garciloga 4.0 — an isolated, deterministic quota engine for tests.
 *
 * This DOES NOT replace the production consume_quota RPC. In production the
 * counters must be transactional Postgres rows, writable by a privileged
 * validated server operation only, with Stripe Test verified independently.
 */
import { billingCycle, paidThroughFromVerifiedInvoice, type PaidPeriod } from "./garciloga4-billing-lifecycle.ts";

export type QuotaMetric = "exercises" | "exams" | "ai_queries" | "projects";
export type QuotaLedger = {
  userId: string;
  cycleKey: string;
  startMs: number;
  endMs: number;
  metric: QuotaMetric;
  used: number;
  limit: number; // -1 means unlimited, no other negative allowed
  processed: Record<string,{amount:number;fingerprint:string}>;
};
export type QuotaResult = {
  allowed: boolean;
  remaining: number;
  reason: "granted"|"duplicate"|"limit_reached";
  ledger: QuotaLedger;
};

function assertSafeNonnegative(n:number,name:string){
  if(!Number.isSafeInteger(n)||n<0)throw Error("INVALID_"+name);
}
function assertLimit(n:number){
  if(n!==-1)assertSafeNonnegative(n,"LIMIT");
}
/** Only server-verified periods can open counters. An unpaid invoice can't reset usage. */
export function startQuotaCycle(params:{
  userId:string;
  period:PaidPeriod;
  metric:QuotaMetric;
  serverApprovedLimit:number;
  verifiedInvoicePaid:boolean;
}):QuotaLedger{
  if(!params.userId||params.userId.length>128||!["exercises","exams","ai_queries","projects"].includes(params.metric))
    throw Error("INVALID_QUOTA_ACTOR");
  if(!params.verifiedInvoicePaid||!paidThroughFromVerifiedInvoice(params.period))
    throw Error("PAID_INVOICE_REQUIRED");
  assertLimit(params.serverApprovedLimit);
  const cycle=billingCycle(params.period);
  return {userId:params.userId,cycleKey:cycle.key,
    startMs:cycle.startMs,endMs:cycle.endMs,metric:params.metric,
    used:0,limit:params.serverApprovedLimit,processed:{}};
}
/**
 * Pure business rule: duplicate attempt ID with same payload does not double
 * consume quota; same ID with altered payload is an error.
 * Actual concurrent requests MUST lock the same DB row before applying this.
 */
export function applyQuotaAttempt(ledger:QuotaLedger,request:{
  attemptId:string;amount:number;fingerprint:string;nowMs:number;
}):QuotaResult {
  const {attemptId,amount,fingerprint,nowMs}=request;
  if(!/^[A-Za-z0-9_-]{8,100}$/.test(attemptId)||!fingerprint||fingerprint.length>128)
    throw Error("INVALID_QUOTA_ATTEMPT");
  if(!Number.isSafeInteger(amount)||amount<=0||amount>100000)
    throw Error("INVALID_QUOTA_AMOUNT");
  if(!Number.isFinite(nowMs)||nowMs<ledger.startMs||nowMs>=ledger.endMs)
    throw Error("QUOTA_PERIOD_NOT_ACTIVE");
  assertSafeNonnegative(ledger.used,"USED");
  assertLimit(ledger.limit);
  const already=Object.hasOwn(ledger.processed,attemptId)?ledger.processed[attemptId]:undefined;
  if(already){
    if(already.amount!==amount||already.fingerprint!==fingerprint)
      throw Error("QUOTA_IDEMPOTENCY_CONFLICT");
    return {allowed:true,reason:"duplicate",remaining:ledger.limit<0?-1:Math.max(0,ledger.limit-ledger.used),ledger};
  }
  if(ledger.limit>=0&&(ledger.used>ledger.limit||amount>ledger.limit-ledger.used))
    return {allowed:false,reason:"limit_reached",remaining:Math.max(0,ledger.limit-ledger.used),ledger};
  if(!Number.isSafeInteger(ledger.used+amount))throw Error("QUOTA_OVERFLOW");
  const next={...ledger,used:ledger.used+amount,
    processed:{...ledger.processed,[attemptId]:{amount,fingerprint}}};
  return {allowed:true,reason:"granted",remaining:next.limit<0?-1:Math.max(0,next.limit-next.used),ledger:next};
}
/**
 * T04: A paid, provider-confirmed plan change modifies the available LIMIT,
 * never cycle identity, spent units, or the dedup record. Downgrade cannot
 * erase historic uses; new lower limit can be below spent units.
 * Caller must verify the NEW invoice and ownership before passing true.
 */
export function applyPaidPlanChange(
  existing:QuotaLedger,
  updatedLimit:number,
  confirmedPayment:boolean,
  sameCycleKey:string
):QuotaLedger{
  assertLimit(updatedLimit);
  if(!confirmedPayment)throw Error("PLAN_CHANGE_UNPAID");
  if(sameCycleKey!==existing.cycleKey)throw Error("PLAN_CHANGE_REQUIRES_SAME_CYCLE");
  return {...existing,limit:updatedLimit};
}
/**
 * Renewal occurs only at the next verified period with an invoice confirmed
 * paid; "renew" cannot be triggered by a new calendar month or self-report.
 */
export function renewQuotaCycle(existing:QuotaLedger,nextPeriod:PaidPeriod,
  approvedLimit:number,verifiedInvoicePaid:boolean):QuotaLedger{
  if(existing.cycleKey.split(":")[0]!==nextPeriod.subscriptionId)
    throw Error("RENEWAL_SUBSCRIPTION_MISMATCH");
  const next=billingCycle(nextPeriod);
  if(next.startMs<existing.endMs||next.startMs>existing.endMs+86400000)
    throw Error("RENEWAL_WINDOW_MISMATCH");
  return startQuotaCycle({userId:existing.userId,period:nextPeriod,
    metric:existing.metric,serverApprovedLimit:approvedLimit,verifiedInvoicePaid});
}
/**
 * T03 B: compute a maximum affordable annual evaluation allowance. Inputs
 * MUST include Stripe fees, provider cost, taxes, expected support/ops and a
 * required cash contribution; no actual plan prices/limits are set here.
 * Returned number is an upper bound, NOT a customer entitlement. A human must
 * separately approve published limits and consumer-facing contractual terms.
 */
export function maximumAnnualEvaluations(input:{
  annualRevenueCents:number;
  estimatedProcessingAndTaxCents:number;
  annualPlatformAndSupportCents:number;
  minimumContributionCents:number;
  providerCostPerEvaluationCents:number;
}):{maximum:number;spendableCents:number}{
  for(const [key,value] of Object.entries(input)){
    if(!Number.isSafeInteger(value)||value<0)
      throw Error("INVALID_ANNUAL_COST:"+key);
  }
  if(input.providerCostPerEvaluationCents<=0)throw Error("INVALID_PROVIDER_UNIT_COST");
  const spendableCents=Math.max(0,input.annualRevenueCents-
    input.estimatedProcessingAndTaxCents-
    input.annualPlatformAndSupportCents-input.minimumContributionCents);
  return {maximum:Math.floor(spendableCents/input.providerCostPerEvaluationCents),spendableCents};
}

import test from "node:test";
import assert from "node:assert/strict";
import {
  startQuotaCycle,applyQuotaAttempt,applyPaidPlanChange,
  renewQuotaCycle,maximumAnnualEvaluations
} from "../lib/garciloga4-cycle-quota.ts";
const p={
 subscriptionId:"sub_Demo01",customerId:"cus_Demo01",
 basePriceId:"price_Demo01",periodStart:"2026-10-19T10:00:00.000Z",
 periodEnd:"2026-11-19T10:00:00.000Z",latestInvoiceId:"in_Demo01",invoiceStatus:"paid"
};
const mk=(period=p,limit=4)=>startQuotaCycle({userId:"synthetic-learner",period,
 metric:"exams",serverApprovedLimit:limit,verifiedInvoicePaid:true});
const at=(iso)=>Date.parse(iso);
test("T02/F07: counters persist through month boundary until billed cycle boundary",()=>{
 const start=mk();
 const first=applyQuotaAttempt(start,{attemptId:"attempt-A001",amount:2,fingerprint:"payload-1",nowMs:at("2026-10-20T00:00:00Z")});
 const next=applyQuotaAttempt(first.ledger,{attemptId:"attempt-A002",amount:1,fingerprint:"payload-2",nowMs:at("2026-11-01T00:00:00Z")});
 assert.equal(next.ledger.used,3);
 assert.equal(next.ledger.cycleKey,start.cycleKey);
 assert.equal(next.remaining,1);
 assert.throws(()=>applyQuotaAttempt(next.ledger,{attemptId:"attempt-A003",amount:1,fingerprint:"x",nowMs:at(p.periodEnd)}),/QUOTA_PERIOD_NOT_ACTIVE/);
});
test("T04: paid upgrade changes cap but preserves used units and prior attempts",()=>{
 let ledger=mk();
 ledger=applyQuotaAttempt(ledger,{attemptId:"attempt-A001",amount:3,fingerprint:"payload-a",nowMs:at("2026-10-21T00:00:00Z")}).ledger;
 assert.throws(()=>applyPaidPlanChange(ledger,10,false,ledger.cycleKey),/PLAN_CHANGE_UNPAID/);
 assert.throws(()=>applyPaidPlanChange(ledger,10,true,"other-cycle"),/PLAN_CHANGE_REQUIRES_SAME_CYCLE/);
 const upgraded=applyPaidPlanChange(ledger,10,true,ledger.cycleKey);
 assert.equal(upgraded.limit,10);assert.equal(upgraded.used,3);
 const duplicate=applyQuotaAttempt(upgraded,{attemptId:"attempt-A001",amount:3,fingerprint:"payload-a",nowMs:at("2026-11-10T00:00:00Z")});
 assert.equal(duplicate.reason,"duplicate");
 assert.equal(duplicate.ledger.used,3);
 const downgraded=applyPaidPlanChange(upgraded,2,true,ledger.cycleKey);
 assert.equal(downgraded.used,3);
 assert.equal(applyQuotaAttempt(downgraded,{attemptId:"attempt-A002",amount:1,fingerprint:"x",nowMs:at("2026-11-10T00:00:00Z")}).allowed,false);
});
test("F10: same id with modified amount or payload always fails",()=>{
 const after=applyQuotaAttempt(mk(),{attemptId:"attempt-A001",amount:1,fingerprint:"payload-a",nowMs:at("2026-10-21T00:00:00Z")}).ledger;
 assert.throws(()=>applyQuotaAttempt(after,{attemptId:"attempt-A001",amount:2,fingerprint:"payload-a",nowMs:at("2026-10-22T00:00:00Z")}),/QUOTA_IDEMPOTENCY_CONFLICT/);
 assert.throws(()=>applyQuotaAttempt(after,{attemptId:"attempt-A001",amount:1,fingerprint:"altered",nowMs:at("2026-10-22T00:00:00Z")}),/QUOTA_IDEMPOTENCY_CONFLICT/);
});
test("F07: unpaid invoice or month boundary cannot reset cycle",()=>{
 const old=mk();
 const following={...p,periodStart:p.periodEnd,periodEnd:"2026-12-19T10:00:00.000Z",latestInvoiceId:"in_Demo02"};
 assert.throws(()=>renewQuotaCycle(old,{...following,invoiceStatus:"open"},5,false),/PAID_INVOICE_REQUIRED/);
 assert.throws(()=>renewQuotaCycle(old,{...following,subscriptionId:"sub_Foreign01"},5,true),/RENEWAL_SUBSCRIPTION_MISMATCH/);
 assert.throws(()=>renewQuotaCycle(old,{...following,periodStart:"2026-11-01T10:00:00.000Z"},5,true),/RENEWAL_WINDOW_MISMATCH/);
 const rolled=renewQuotaCycle(old,following,5,true);
 assert.equal(rolled.used,0);
 assert.notEqual(rolled.cycleKey,old.cycleKey);
});
test("T03: annual budget cap requires a provider unit cost and contribution margin",()=>{
 const b=maximumAnnualEvaluations({annualRevenueCents:200000,
 estimatedProcessingAndTaxCents:30000,annualPlatformAndSupportCents:45000,
 minimumContributionCents:100000,providerCostPerEvaluationCents:500});
 assert.deepEqual(b,{spendableCents:25000,maximum:50});
 assert.deepEqual(maximumAnnualEvaluations({annualRevenueCents:100,
 estimatedProcessingAndTaxCents:300,annualPlatformAndSupportCents:0,
 minimumContributionCents:0,providerCostPerEvaluationCents:500}),{spendableCents:0,maximum:0});
 assert.throws(()=>maximumAnnualEvaluations({annualRevenueCents:10,
 estimatedProcessingAndTaxCents:0,annualPlatformAndSupportCents:0,
 minimumContributionCents:0,providerCostPerEvaluationCents:0}),/INVALID_PROVIDER_UNIT_COST/);
});
test("F07: separate annual period has exactly one annual envelope, not 12 monthly refreshes",()=>{
 const year={...p,periodEnd:"2027-10-19T10:00:00.000Z"};
 let ledger=mk(year,100);
 const first=applyQuotaAttempt(ledger,{attemptId:"attempt-A001",amount:25,fingerprint:"p",nowMs:at("2026-10-20T00:00:00Z")});
 ledger=first.ledger;
 const tenMonthsLater=applyQuotaAttempt(ledger,{attemptId:"attempt-A002",amount:60,fingerprint:"q",nowMs:at("2027-08-20T00:00:00Z")});
 assert.equal(tenMonthsLater.ledger.used,85);assert.equal(tenMonthsLater.remaining,15);
});


test("adversarial idempotency keys do not inherit prototype entries",()=>{
  let ledger=mk();
  const options=["__proto__","constructor"];
  for(const [i,key] of options.entries()){
    const result=applyQuotaAttempt(ledger,{attemptId:key,amount:1,fingerprint:"unique-"+i,
      nowMs:at("2026-10-25T00:00:00Z")});
    assert.equal(result.reason,"granted");
    ledger=result.ledger;
  }
  assert.equal(ledger.used,2);
  assert.equal(applyQuotaAttempt(ledger,{attemptId:"constructor",amount:1,fingerprint:"unique-1",
    nowMs:at("2026-10-26T00:00:00Z")}).reason,"duplicate");
});
test("a Boolean flag alone can never fabricate a paid invoice",()=>{
  assert.throws(()=>startQuotaCycle({userId:"synthetic-learner",
    period:{...p,latestInvoiceId:null},metric:"exams",
    serverApprovedLimit:10,verifiedInvoicePaid:true}),/PAID_INVOICE_REQUIRED/);
});

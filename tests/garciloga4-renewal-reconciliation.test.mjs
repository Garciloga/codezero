import test from "node:test";
import assert from "node:assert/strict";
import {decideRenewal} from "../lib/garciloga4-renewal-reconciliation.ts";

const snapshot={
  eventType:"invoice.paid",
  invoice:{id:"in_Synthetic11",status:"paid",customerId:"cus_Synthetic11",
    subscriptionId:"sub_Synthetic11",billedPriceIds:["price_Tutor","price_Pro"]},
  subscription:{id:"sub_Synthetic11",customerId:"cus_Synthetic11",
    latestInvoiceId:"in_Synthetic11",status:"active",basePriceId:"price_Pro",
    basePeriodStart:"2026-11-13T00:00:00.000Z",basePeriodEnd:"2026-12-13T00:00:00.000Z"},
  account:{stripeSubscriptionId:"sub_Synthetic11",stripeCustomerId:"cus_Synthetic11",
    paidAccessUntil:"2026-11-13T00:00:00.000Z"},
  allowedBasePriceIds:["price_Starter","price_Pro"]
};
const reconcile=(changes={})=>decideRenewal({...snapshot,...changes});
test("renews paid monthly period from base plan, not tutor addon",()=>{
  assert.deepEqual(reconcile(),{action:"renewed",
    paidAccessUntil:"2026-12-13T00:00:00.000Z",billingStatus:"active"});
});
test("unpaid renewal preserves already paid time; failure is not a renewal",()=>{
  const args={eventType:"invoice.payment_failed",
    invoice:{...snapshot.invoice,status:"open"},
    subscription:{...snapshot.subscription,status:"past_due"}};
  assert.deepEqual(reconcile(args),{action:"payment_failed",
    paidAccessUntil:snapshot.account.paidAccessUntil,billingStatus:"past_due"});
  assert.equal(reconcile({...args,invoice:{...args.invoice,status:"paid"}}).action,"ignore");
  assert.equal(reconcile({...args,subscription:{...args.subscription,status:"active"}}).action,"ignore");
});
test("provider-paid retries cannot regress a recovered account",()=>{
  const account={...snapshot.account,paidAccessUntil:"2027-01-13T00:00:00.000Z"};
  assert.equal(reconcile({account}).paidAccessUntil,account.paidAccessUntil);
  assert.deepEqual(reconcile({eventType:"invoice.payment_failed",account}),
    {action:"ignore",reason:"provider_already_recovered"});
});
test("replays and late invoices have deterministic decisions",()=>{
  assert.deepEqual(reconcile(),reconcile());
  assert.deepEqual(reconcile({invoice:{...snapshot.invoice,id:"in_Synthetic10"}}),
    {action:"ignore",reason:"stale_invoice"});
  assert.equal(reconcile({subscription:{...snapshot.subscription,latestInvoiceId:null}}).action,"ignore");
});
test("cross-customer and cross-subscription events are blocked",()=>{
  assert.equal(reconcile({account:{...snapshot.account,stripeCustomerId:"cus_Other"}}).reason,"wrong_owner");
  assert.equal(reconcile({invoice:{...snapshot.invoice,customerId:"cus_Other"}}).reason,"wrong_owner");
  assert.equal(reconcile({invoice:{...snapshot.invoice,subscriptionId:"sub_Other"}}).reason,"wrong_owner");
  assert.equal(reconcile({account:{...snapshot.account,stripeSubscriptionId:"sub_Other"}}).reason,"wrong_owner");
  assert.equal(reconcile({account:{...snapshot.account,stripeSubscriptionId:null}}).reason,"wrong_owner");
});
test("wrong price, missing invoice line and ambiguous base fail closed",()=>{
  assert.equal(reconcile({subscription:{...snapshot.subscription,basePriceId:null}}).reason,"unrecognized_plan");
  assert.equal(reconcile({invoice:{...snapshot.invoice,billedPriceIds:["price_Tutor"]}}).reason,"unrecognized_plan");
  assert.equal(reconcile({allowedBasePriceIds:["price_Starter"]}).reason,"unrecognized_plan");
});
test("annual plans only extend for a verified paid invoice",()=>{
  const subscription={...snapshot.subscription,
    basePeriodEnd:"2027-11-13T00:00:00.000Z"};
  assert.equal(reconcile({subscription}).paidAccessUntil,subscription.basePeriodEnd);
  assert.equal(reconcile({subscription,invoice:{...snapshot.invoice,status:"open"}}).action,"ignore");
});
test("invalid date, >370d period and corrupt existing entitlement never extend",()=>{
  assert.equal(reconcile({subscription:{...snapshot.subscription,basePeriodStart:"bad"}}).reason,"invalid_period");
  assert.equal(reconcile({subscription:{...snapshot.subscription,basePeriodEnd:"2028-12-13T00:00:00.000Z"}}).reason,"invalid_period");
  assert.equal(reconcile({account:{...snapshot.account,paidAccessUntil:"invalid"}}).reason,"invalid_period");
});
test("canceled, unpaid or incomplete subscriptions cannot silently renew",()=>{
  for(const status of ["canceled","unpaid","incomplete","past_due"])
    assert.deepEqual(reconcile({subscription:{...snapshot.subscription,status}}),
      {action:"ignore",reason:"unconfirmed_payment"});
});

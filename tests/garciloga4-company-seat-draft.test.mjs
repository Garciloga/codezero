import test from "node:test";
import assert from "node:assert/strict";
import {decideDraftCompanySeatGrant,mayManageCompanyBilling}
 from "../lib/garciloga4-company-seat-draft.ts";
const start="2026-10-13T00:00:00.000Z",end="2026-11-13T00:00:00.000Z";
const order={orderId:"synthetic-order",organizationId:"org-A",customerId:"cus_Synth",
 subscriptionId:"sub_Synth",grantedSeats:5,usedSeats:4,plan:"starter",
 paidThrough:start};
const invoice={id:"in_Synth",status:"paid",livemode:false,customerId:"cus_Synth",
 subscriptionId:"sub_Synth",lines:[{priceId:"price_Starter",quantity:6,
 periodStart:start,periodEnd:end},{priceId:"price_Addon",quantity:1,
 periodStart:start,periodEnd:end}]};
const subscription={id:"sub_Synth",customerId:"cus_Synth",latestInvoiceId:"in_Synth",
 status:"active",livemode:false,pendingUpdate:false,basePriceId:"price_Starter",
 baseQuantity:6,basePeriodStart:start,basePeriodEnd:end};
const fixture={order,expectedOrderId:order.orderId,
 expectedOrganizationId:order.organizationId,invoice,subscription,
 allowedBasePricePlans:{price_Starter:"starter",price_Pro:"pro"},
 nowMs:Date.parse("2026-10-20T00:00:00.000Z")};
const decide=(changes={})=>decideDraftCompanySeatGrant({...fixture,...changes});
test("B01 paid monthly invoice grants exact billed seats, not addon quantity",()=>{
 assert.deepEqual(decide(),{action:"grant",plan:"starter",seats:6,paidThrough:end});
});
test("B02 annual paid period is allowed without monthly reset",()=>{
 const annualEnd="2027-10-13T00:00:00.000Z";
 assert.equal(decide({invoice:{...invoice,lines:invoice.lines.map(l=>({...l,periodEnd:annualEnd}))},
 subscription:{...subscription,basePeriodEnd:annualEnd}}).paidThrough,annualEnd);
});
test("B03 failed renewal, inactive provider and pending update never grant",()=>{
 assert.equal(decide({invoice:{...invoice,status:"open"}}).action,"retain");
 assert.equal(decide({subscription:{...subscription,status:"past_due"}}).action,"retain");
 assert.equal(decide({subscription:{...subscription,pendingUpdate:true}}).reason,"pending_change");
});
test("B04 recovered period cannot regress or replay same seat grant",()=>{
 assert.equal(decide({order:{...order,paidThrough:end,grantedSeats:6}}).reason,"already_paid");
 assert.equal(decide({order:{...order,paidThrough:"2026-12-13T00:00:00.000Z"}}).reason,"already_paid");
 assert.equal(decide({subscription:{...subscription,latestInvoiceId:"in_Newer"}}).reason,"stale_invoice");
});
test("B05 mismatched customer, subscription, order or tenant denied",()=>{
 assert.equal(decide({invoice:{...invoice,customerId:"cus_Foreign"}}).reason,"owner_mismatch");
 assert.equal(decide({order:{...order,subscriptionId:"sub_Foreign"}}).reason,"owner_mismatch");
 assert.equal(decide({expectedOrganizationId:"org-B"}).reason,"order_or_tenant_mismatch");
 assert.equal(decide({expectedOrderId:"other"}).reason,"order_or_tenant_mismatch");
});
test("B06 live mode or ambiguous base price cannot grant",()=>{
 assert.equal(decide({invoice:{...invoice,livemode:true}}).reason,"test_mode_required");
 assert.equal(decide({subscription:{...subscription,livemode:true}}).reason,"test_mode_required");
 assert.equal(decide({invoice:{...invoice,lines:[...invoice.lines,
 {...invoice.lines[0],priceId:"price_Pro"}]}}).reason,"ambiguous_or_missing_base_price");
});
test("B07 quantity change requires invoice line match, no unpaid expansion",()=>{
 assert.equal(decide({subscription:{...subscription,baseQuantity:8}}).reason,"quantity_unverified");
 assert.equal(decide({invoice:{...invoice,lines:[{...invoice.lines[0],quantity:4}]}}).reason,"quantity_unverified");
 assert.equal(decide({order:{...order,usedSeats:7}}).reason,"seats_below_usage");
});
test("B08 invoice period must match provider; expired or invalid cannot grant",()=>{
 assert.equal(decide({subscription:{...subscription,basePeriodEnd:"2026-12-13T00:00:00.000Z"}}).reason,"invoice_period_mismatch");
 assert.equal(decide({nowMs:Date.parse(end)}).reason,"invalid_or_expired_period");
 assert.equal(decide({invoice:{...invoice,lines:invoice.lines.map(l=>({...l,periodEnd:start}))},
 subscription:{...subscription,basePeriodEnd:start}}).reason,"invalid_or_expired_period");
});
test("B09 invalid prior grant does not erase or rewrite history",()=>{
 assert.equal(decide({order:{...order,paidThrough:"corrupt"}}).reason,"corrupt_prior_entitlement");
 assert.equal(decide({order:{...order,usedSeats:-1}}).reason,"seats_below_usage");
});
test("B10 only active same-tenant company owner/admin may manage billing UI",()=>{
 const actor={requestedOrganizationId:"org-A",membershipOrganizationId:"org-A",
 membershipActive:true,membershipRole:"owner",profileStatus:"active",platformRole:"student"};
 assert.equal(mayManageCompanyBilling(actor),true);
 assert.equal(mayManageCompanyBilling({...actor,membershipRole:"admin"}),true);
 for(const change of [{membershipRole:"manager"},{membershipRole:"learner"},
 {membershipActive:false},{profileStatus:"inactive"},{platformRole:"owner"},
 {membershipOrganizationId:"org-B"},{requestedOrganizationId:""}])
  assert.equal(mayManageCompanyBilling({...actor,...change}),false);
});

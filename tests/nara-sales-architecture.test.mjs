import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {NARA_SALES_PHASE,nextSalesStage,salesLeadDedupKey} from "../lib/nara/sales/domain.ts";
import {INITIAL_SALES_POLICY,assessSalesContact} from "../lib/nara/sales/guardrails.ts";

const lead={id:"lead-1",workspaceId:"garciloga-internal",origin:"apollo",externalRef:"record-1",
 companyName:"Ejemplo",offering:"time_tracking",stage:"outreach_ready",lastChangedAt:"2026-11-06T12:00:00Z"};
const context={lead,workspaceId:lead.workspaceId,permissionVerified:true,
 contactSuppressed:false,duplicateDetected:false,validBusinessHours:true,senderConnected:true};
const delegated={enabled:true,ownerDelegated:true,outboundEnabled:true,
 dailyContactLimit:5,contactsToday:0,paidBudgetMxn:0};

test("phase 1 is architectural and defaults to no spend or outbound",()=>{
 assert.equal(NARA_SALES_PHASE,"architecture_only");
 assert.equal(INITIAL_SALES_POLICY.enabled,false);
 assert.equal(INITIAL_SALES_POLICY.outboundEnabled,false);
 assert.equal(INITIAL_SALES_POLICY.paidBudgetMxn,0);
 assert.deepEqual(assessSalesContact(INITIAL_SALES_POLICY,context),
  {allowed:false,reason:"DISABLED",paidBudgetMxn:0});
});
test("commercial stage transitions are ordered; opt-out is terminal",()=>{
 const steps=["qualify","prepare_outreach","record_contact","record_reply",
  "request_demo","prepare_proposal","close_won"];
 let stage="discovered";
 for(const event of steps)stage=nextSalesStage(stage,event);
 assert.equal(stage,"won");
 assert.equal(nextSalesStage("contacted","opt_out"),"do_not_contact");
 assert.throws(()=>nextSalesStage("do_not_contact","record_reply"),/TERMINAL/);
 assert.throws(()=>nextSalesStage("discovered","record_contact"),/INVALID_TRANSITION/);
 assert.equal(nextSalesStage("qualified","close_lost"),"lost");
});
test("dedup namespace separates tenants and rejects missing source reference",()=>{
 assert.notEqual(salesLeadDedupKey(lead),salesLeadDedupKey({...lead,workspaceId:"other"}));
 assert.notEqual(salesLeadDedupKey(lead),salesLeadDedupKey({...lead,origin:"manual"}));
 assert.throws(()=>salesLeadDedupKey({...lead,externalRef:null}),/REFERENCE_REQUIRED/);
});
test("delegate permission and sender all required before contact eligibility",()=>{
 assert.equal(assessSalesContact({...delegated,ownerDelegated:false},context).reason,"NOT_DELEGATED");
 assert.equal(assessSalesContact({...delegated,outboundEnabled:false},context).reason,"OUTBOUND_DISABLED");
 assert.equal(assessSalesContact({...delegated,paidBudgetMxn:1},context).reason,"INVALID_POLICY");
 assert.equal(assessSalesContact(delegated,{...context,workspaceId:"different"}).reason,"TENANT_MISMATCH");
 assert.equal(assessSalesContact(delegated,{...context,lead:{...lead,stage:"discovered"}}).reason,"NOT_READY");
 assert.equal(assessSalesContact(delegated,{...context,contactSuppressed:true}).reason,"SUPPRESSED");
 assert.equal(assessSalesContact(delegated,{...context,permissionVerified:false}).reason,"CONTACT_NOT_PERMITTED");
 assert.equal(assessSalesContact(delegated,{...context,duplicateDetected:true}).reason,"DUPLICATE");
 assert.equal(assessSalesContact(delegated,{...context,validBusinessHours:false}).reason,"OUTSIDE_BUSINESS_HOURS");
 assert.equal(assessSalesContact({...delegated,contactsToday:5},context).reason,"QUOTA_EXHAUSTED");
 assert.equal(assessSalesContact(delegated,{...context,senderConnected:false}).reason,"SENDER_MISSING");
 assert.equal(assessSalesContact(delegated,context).reason,"ELIGIBLE");
});
test("invalid quota values fail closed",()=>{
 for(const dailyContactLimit of [NaN,-1,1.2])
  assert.equal(assessSalesContact({...delegated,dailyContactLimit},context).reason,"INVALID_POLICY");
 assert.equal(assessSalesContact({...delegated,contactsToday:-1},context).reason,"INVALID_POLICY");
});
test("read-only diagnostics are private, owner-only, off by default, non-mutating",()=>{
 const route=readFileSync(new URL("../app/api/admin/nara-sales/route.ts",import.meta.url),"utf8");
 assert.match(route,/GARCILOGA_NARA_SALES_READONLY_ENABLED!=="1"/);
 assert.match(route,/auth\.getUser\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/private, no-store/);
 assert.match(route,/canContact:false,canSpendOnAds:false/);
 assert.doesNotMatch(route,/export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)/);
 assert.doesNotMatch(route,/fetch\(|sendEmail|sendMessage|createLead|service_role/);
});

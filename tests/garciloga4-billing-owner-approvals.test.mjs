import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {annualBillingConfigured,basePriceId,parseBillingInterval} from "../lib/billing-interval.ts";
const manifest=JSON.parse(readFileSync(new URL("../docs/roadmap/garciloga4-approved-billing-decisions.json",import.meta.url),"utf8"));
test("F01-F10 selections reflect exact owner approval with no implicit P/O signoff",()=>{
 const ids=manifest.decisions.map(x=>x.id);
 assert.deepEqual(ids,Array.from({length:10},(_,i)=>"F"+String(i+1).padStart(2,"0")));
 assert.deepEqual(manifest.decisions.map(x=>x.choice),["B","B","C","B","B","B","B","C","C","C"]);
 assert.equal(manifest.noProductionDeployment,true);
 assert.equal(manifest.noLiveStripeAccess,true);
 assert.equal(manifest.decisions.every(x=>x.production==="not_authorized"&&x.qa==="not_complete"),true);
 assert.ok(manifest.excludesWithoutFurtherApproval.includes("P01..P11"));
 assert.ok(manifest.excludesWithoutFurtherApproval.includes("O01..O12"));
});
test("billing decision dependencies are acyclic and F01 precedes quota and recovery",()=>{
 const byId=new Map(manifest.decisions.map(d=>[d.id,d]));
 const seen=new Set(),stack=new Set();
 function visit(id){
  assert.ok(byId.has(id),"Unknown decision "+id);
  if(seen.has(id))return;
  assert.ok(!stack.has(id),"Dependency loop: "+id);
  stack.add(id);
  for(const dep of byId.get(id).dependencies)visit(dep);
  stack.delete(id);seen.add(id);
 }
 for(const id of byId.keys())visit(id);
 assert.ok(byId.get("F03").dependencies.includes("F02"));
 assert.ok(byId.get("F07").dependencies.includes("F01"));
});
test("F08 annual checkout is gated until both annual price ids are configured",()=>{
 assert.equal(annualBillingConfigured({}),false);
 assert.equal(annualBillingConfigured({STRIPE_STARTER_ANNUAL_PRICE_ID:"price_A"}),false);
 const env={
 STRIPE_STARTER_ANNUAL_PRICE_ID:"price_A",
 STRIPE_PRO_ANNUAL_PRICE_ID:"price_B"
 };
 assert.equal(annualBillingConfigured(env),true);
 assert.equal(basePriceId("pro","year",env),"price_B");
 assert.equal(parseBillingInterval("year"),"year");
 assert.equal(parseBillingInterval("decade"),null);
});

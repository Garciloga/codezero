import test from "node:test";
import assert from "node:assert/strict";
import {
 SYNTHETIC_COURSE_CASES,SYNTHETIC_TICKETS,SYNTHETIC_KB,FARO_ACCOUNT,
 simulateSyntheticRenewal,FARO_RISKS,calculateSyntheticResidualRisk,
 SCRIPTED_ROLEPLAYS,simulateGitWorkflow,POSTMORTEMS,syntheticDeskSummary
} from "../lib/garciloga4-synthetic-workbench.ts";

test("P01/R08: fictitious desk, KB and tickets remain internally consistent",()=>{
 const x=syntheticDeskSummary(SYNTHETIC_TICKETS);
 assert.deepEqual([x.count,x.open,x.escalated,x.resolved],[3,1,1,1]);
 assert.equal(x.notRealSla,true);
 for(const ticket of SYNTHETIC_TICKETS){
  assert.ok(ticket.kbKey&&Object.hasOwn(SYNTHETIC_KB,ticket.kbKey));
  assert.ok(SYNTHETIC_KB[ticket.kbKey].steps.length>=3);
 }
 assert.throws(()=>syntheticDeskSummary([SYNTHETIC_TICKETS[0],SYNTHETIC_TICKETS[0]]),/INVALID_SYNTHETIC_TICKET/);
 assert.throws(()=>syntheticDeskSummary([{...SYNTHETIC_TICKETS[0],organizationId:"other_company"}]),/INVALID_SYNTHETIC_TICKET/);
});
test("R01 C: all seven new teaching themes get detailed standalone fictional cases",()=>{
 assert.equal(SYNTHETIC_COURSE_CASES.length,7);
 const seen=new Set();
 for(const s of SYNTHETIC_COURSE_CASES){
  assert.ok(!seen.has(s.id));seen.add(s.id);
  assert.equal(s.decisionOptions.length,3);
  assert.ok(s.artifacts.length>=3);
  assert.ok(s.coreEvidence.length>=3);
  assert.ok(s.criticalFailure.length>=20);
  assert.ok(s.situation.length>50);
 }
 assert.deepEqual([...seen],[
  "engineering_escalation","risky_implementation","business_integration","product_gap",
  "adoption_change","renewal_roi","multi_country_support"]);
});
test("P03: discounted KAM renewal is only an unapproved fictional estimate",()=>{
 const original=simulateSyntheticRenewal(FARO_ACCOUNT,0);
 const discounted=simulateSyntheticRenewal(FARO_ACCOUNT,.3);
 assert.equal(original.approvalRequired,false);
 assert.equal(discounted.approvalRequired,true);
 assert.equal(discounted.bindingOffer,false);
 assert.ok(discounted.contributionCents<original.contributionCents);
 assert.equal(discounted.revenueCents,31500000);
 assert.throws(()=>simulateSyntheticRenewal(FARO_ACCOUNT,-.1),/INVALID_SYNTHETIC_RENEWAL/);
 assert.throws(()=>simulateSyntheticRenewal({...FARO_ACCOUNT,companyId:"real_client"},.3),/INVALID_SYNTHETIC_RENEWAL/);
});
test("P02: risk matrix has bounded inputs and cannot approve governance automatically",()=>{
 assert.equal(FARO_RISKS.length,3);
 for(const row of FARO_RISKS){
  const s=calculateSyntheticResidualRisk(row);
  assert.ok(s.inherent>=s.residual);
  assert.ok(s.residual>=0);
  assert.equal(s.approvalAutomaticallyGranted,false);
  assert.equal(s.diagnosticOnly,true);
 }
 assert.throws(()=>calculateSyntheticResidualRisk({...FARO_RISKS[0],impact:7}),/INVALID_RISK_INPUT/);
});
test("P06/P07: purely scripted roleplays and fake Git actions never connect networks",()=>{
 assert.equal(SCRIPTED_ROLEPLAYS.length,3);
 assert.ok(SCRIPTED_ROLEPLAYS.every(x=>x.choices.length===2));
 const simulation=simulateGitWorkflow(["open_issue","create_branch","open_pr","review_pr"]);
 assert.equal(simulation.completed,true);
 assert.equal(simulation.remoteChanges,false);
 assert.equal(simulation.githubConnected,false);
 assert.throws(()=>simulateGitWorkflow(["open_pr"]),/GIT_TRAINING_ORDER/);
 assert.throws(()=>simulateGitWorkflow(["open_issue","open_issue"]),/INVALID_GIT_TRAINING_STEP/);
});
test("P11: three distinct fictitious postmortems contain evidence, causes and corrections",()=>{
 assert.equal(POSTMORTEMS.length,3);
 assert.equal(new Set(POSTMORTEMS.map(x=>x.id)).size,3);
 for(const p of POSTMORTEMS){
  assert.ok(p.evidence.length>=2&&p.corrective.length>=2);
  assert.ok(p.rootCauseHypothesis.length>10);
 }
});

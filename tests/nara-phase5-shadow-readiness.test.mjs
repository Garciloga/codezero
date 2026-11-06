import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assessNaraPhase5Shadow} from "../lib/nara/phase5-shadow-readiness.ts";

const now="2026-11-09T15:00:00.000Z";
const phase3={
 backendPublishingBlocked:true,activePublisher:"chatgpt",
 scheduledInternalJobs:0,paidSpendProhibited:true,
 draftPreparationConfigured:true,bufferDirectRead:"available"
};
const reconciliation={
 source:"chatgpt_connector_attested",checkedJobs:1,
 checkedExternalPosts:2,observationLimitReached:false,
 invalidRows:0,drafts:[{status:"no_match_observed"}]
};
const receipt={
 source:"authenticated_editorial_route",week_start:"2026-11-16",
 completed_at:"2026-11-09T13:17:00.000Z",idea_count:2,draft_count:2
};
const input={phase3,reconciliation,latestAuthenticatedCronSuccess:receipt,observedAt:now};

test("phase5: even the best shadow report cannot schedule, publish, spend or transfer",()=>{
 const r=assessNaraPhase5Shadow(input);
 assert.equal(r.shadowReviewReady,true);
 assert.equal(r.canPublish,false);
 assert.equal(r.canSchedule,false);
 assert.equal(r.readyForPublisherHandover,false);
 assert.equal(r.canSpendOnAds,false);
 assert.equal(r.schedulerOriginVerified,false);
 assert.equal(r.directMetricoolVerified,false);
 assert.equal(r.possibleCollisions,0);
 assert.ok(r.checks.some(c=>c.code==="DIRECT_METRICOOL_READ" &&
   c.state==="externally_unverified"));
});

test("phase5: missing, stale and forged cron receipts fail closed",()=>{
 for(const latestAuthenticatedCronSuccess of [
  null,{...receipt,idea_count:3},
  {...receipt,source:"client_claim"},
  {...receipt,completed_at:"2026-10-01T00:00:00Z"},
  {...receipt,completed_at:"2026-11-10T00:00:00Z"}
 ]){
  const r=assessNaraPhase5Shadow({...input,latestAuthenticatedCronSuccess});
  assert.equal(r.cronEndpointReceiptFresh,false);
  assert.equal(r.shadowReviewReady,false);
 }
});

test("phase5: any collision, stale or incomplete observation blocks shadow readiness",()=>{
 for(const reconciliationChange of [
  {...reconciliation,drafts:[{status:"potential_collision"}]},
  {...reconciliation,drafts:[{status:"unverified"}]},
  {...reconciliation,checkedExternalPosts:0},
  {...reconciliation,invalidRows:1},
  {...reconciliation,observationLimitReached:true},
  {...reconciliation,checkedJobs:100, drafts:[]}
 ]){
  const r=assessNaraPhase5Shadow({...input,reconciliation:reconciliationChange});
  assert.equal(r.shadowReviewReady,false);
 }
});

test("phase5: enabled backend, internal dispatch, absent Buffer and unsafe spend fail closed",()=>{
 for(const patch of [
  {activePublisher:"backend"},{backendPublishingBlocked:false},
  {scheduledInternalJobs:1},{paidSpendProhibited:false},
  {draftPreparationConfigured:false},{bufferDirectRead:"partial"}
 ]){
  assert.equal(assessNaraPhase5Shadow({
   ...input,phase3:{...phase3,...patch}
  }).shadowReviewReady,false);
 }
});

test("phase5: rejects invalid dates and untrusted reconciliation",()=>{
 assert.throws(()=>assessNaraPhase5Shadow({...input,observedAt:"bad"}));
 assert.throws(()=>assessNaraPhase5Shadow({
  ...input,reconciliation:{...reconciliation,checkedJobs:-1}
 }));
 assert.throws(()=>assessNaraPhase5Shadow({
  ...input,reconciliation:{...reconciliation,source:"unknown"}
 }));
});

test("phase5: owner-only API and UI are strictly read-only",()=>{
 const api=readFileSync(new URL(
  "../app/api/admin/nara-phase3-readiness/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL(
  "../app/components/nara-phase3-readiness.tsx",import.meta.url),"utf8");
 assert.match(api,/server\.auth\.getUser\(\)/);
 assert.match(api,/requireOwner\(user\.id\)/);
 assert.match(api,/consumeRateLimit\(/);
 assert.match(api,/nara_connector_owner_latest/);
 assert.match(api,/reconcileNaraDraftsWithExternal/);
 assert.match(api,/assessNaraPhase5Shadow/);
 assert.doesNotMatch(api,/export async function POST|scheduleBufferOnce|createPost|updatePost/);
 assert.match(ui,/Fase 5/);
 assert.match(ui,/Simulación sin publicar/);
});

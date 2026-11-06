import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assessNaraPhase3} from "../lib/nara/phase3-runtime-readiness.ts";

const base={
 queueEnabled:true,planEnabled:true,draftsEnabled:true,
 cronSecretValid:true,ownerConfigured:true,targetConfigured:true,
 policyEnabled:true,paidSpendAllowed:false,bufferReadState:"available",
 activePublisher:"chatgpt",backendReady:false,backendPublishFlag:false,
 internalAutoscheduleFlag:false,autonomousSchedulingFlag:false,
 pendingInternalJobs:0,recordedDrafts:3
};

test("phase3: a configured cron and complete Buffer read never certify real cron run or posting",()=>{
 const d=assessNaraPhase3(base);
 assert.equal(d.draftPreparationConfigured,true);
 assert.equal(d.cronSecretConfigured,true);
 assert.equal(d.cronRegisteredInSource,true);
 assert.equal(d.cronScheduleUtc,"15 13 * * 1");
 assert.equal(d.cronExecutionObserved,false);
 assert.equal(d.cronRunCertified,false);
 assert.equal(d.bufferDirectRead,"available");
 assert.equal(d.backendPublishingBlocked,true);
 assert.equal(d.paidSpendProhibited,true);
 assert.equal(d.providerCoverageComplete,false);
 assert.equal(d.metricoolDirectRead,"unavailable_from_backend");
 assert.equal(d.publicationAuthorized,false);
 assert.equal(d.handoverAuthorized,false);
});

test("phase3: missing cron credential prevents claim of unattended preparation",()=>{
 const d=assessNaraPhase3({...base,cronSecretValid:false});
 assert.equal(d.draftPreparationConfigured,false);
 assert.ok(d.blockers.includes("CRON_SECRET_NOT_VERIFIED"));
 assert.equal(d.cronRunCertified,false);
});

test("phase3: missing owner, targets or opt-in policy fails closed",()=>{
 for(const change of [
   {ownerConfigured:false},{targetConfigured:false},{planEnabled:false},
   {draftsEnabled:false},{queueEnabled:false},{policyEnabled:false},
   {paidSpendAllowed:true}
 ]){
   const d=assessNaraPhase3({...base,...change});
   assert.equal(d.draftPreparationConfigured,false);
   assert.equal(d.publicationAuthorized,false);
 }
});

test("phase3: incomplete provider reads never pass direct connection certification",()=>{
 for(const state of [
   "disabled","missing_credentials","not_allowlisted","unavailable","partial"
 ]){
   const d=assessNaraPhase3({...base,bufferReadState:state});
   assert.equal(d.bufferDirectRead,state);
   assert.ok(d.blockers.includes("DIRECT_BUFFER_READ_NOT_CERTIFIED"));
   assert.equal(d.providerCoverageComplete,false);
 }
});

test("phase3: active backend, send flag or scheduling flags block the safe phase",()=>{
 for(const change of [
   {activePublisher:"backend"},{backendReady:true},
   {backendPublishFlag:true},{internalAutoscheduleFlag:true},
   {autonomousSchedulingFlag:true}
 ]){
   const d=assessNaraPhase3({...base,...change});
   assert.equal(d.backendPublishingBlocked,false);
   assert.ok(d.blockers.includes("PHASE3_PUBLISHER_SAFETY_GUARD_NOT_MET"));
   assert.equal(d.publicationAuthorized,false);
 }
});

test("phase3: invalid queue count is rejected rather than silently approved",()=>{
 assert.throws(()=>assessNaraPhase3({...base,recordedDrafts:-1}),/INVALID_COUNTS/);
 assert.throws(()=>assessNaraPhase3({...base,pendingInternalJobs:0.5}),/INVALID_COUNTS/);
});

test("phase3: privileged route is GET-only, rate-limited and uses allowlisted read-only Buffer inventory",()=>{
 const route=readFileSync(new URL("../app/api/admin/nara-phase3-readiness/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/components/nara-phase3-readiness.tsx",import.meta.url),"utf8");
 const desk=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");
 const config=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
 assert.match(route,/supabase\.auth\.getUser\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/Cache-Control":"private, no-store"/);
 assert.match(route,/GARCILOGA_NARA_BUFFER_READ_ENABLED/);
 assert.match(route,/GARCILOGA_NARA_BUFFER_API_KEY/);
 assert.match(route,/readBufferFullInventory\(/);
 assert.match(route,/process\.env\.CRON_SECRET\.length>=32/);
 assert.match(route,/nara_queue_owner_execution_state/);
 assert.doesNotMatch(route,/export async function POST|scheduleBufferOnce|nara_buffer_claim_next|createPost|updatePost|deletePost/);
 assert.ok(config.crons.some(x=>x.path==="/api/cron/nara-editorial-plan"&&x.schedule==="15 13 * * 1"));
 assert.ok(!config.crons.some(x=>/nara.*publish|nara.*confirm/i.test(x.path)));
 assert.match(desk,/NaraPhase3Readiness/);
 assert.match(ui,/Este diagnóstico nunca autoriza una publicación/);
 assert.match(ui,/sin consulta independiente certificada/);
});

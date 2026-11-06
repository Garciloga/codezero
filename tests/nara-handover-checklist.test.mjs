import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assessHandoverReadiness} from "../lib/nara/handover-readiness.ts";
import {buildHandoverChecklist} from "../lib/nara/handover-checklist.ts";
import {summarizeConnectorSchedule} from "../lib/nara/connector-schedule-summary.ts";

const at="2026-11-05T18:00:00Z";
const chatgpt={
  active_executor:"chatgpt",backend_ready:false,
  handover_attested:false,evidence_valid_until:null,
  evidence_week:null,external_weekly_posts:null
};
const buffer={observedAt:"2026-11-05T17:59:00Z",accountIdentity:"linkedin:garciloga",
  channelId:"6aebe4a5e29c69a17167edfc",totalPosts:3,
  scheduledPosts:1,sentPosts:2,errorPosts:0,truncated:false};
const crosscheck={
  accountIdentity:"linkedin:garciloga",channelId:buffer.channelId,
  checkedJobs:0,checkedBufferPosts:3,warnings:[],warningsTruncated:false,
  invalidJobs:0,undatedBufferPosts:0,internalLimitReached:false,
  inventoryCompleteAndFresh:true,zeroCollisionVerified:false,
  crossProviderCoverageComplete:false,authorizesPublishing:false,
  source:"buffer_server_readonly"
};
const policy={enabled:false,paid_spend_allowed:false,allowed_channels:["linkedin"]};
const summary=summarizeConnectorSchedule([{
  provider:"metricool",channel:"facebook",
  account_identity:"facebook:garciloga",external_post_id:"post-1",
  remote_label:"PENDING",due_at:"2026-11-07T18:00:00Z",
  observed_at:"2026-11-05T17:59:00Z"
}],at);

test("phase 34: present ChatGPT publisher blocks cutover despite a fresh Buffer read",()=>{
  const report=assessHandoverReadiness(chatgpt,buffer,at,true,null,crosscheck);
  const checks=buildHandoverChecklist(chatgpt,report,policy,summary,true);
  const byCode=Object.fromEntries(checks.checks.map(x=>[x.code,x.status]));
  assert.equal(byCode.OWNER_GATE,"locally_verified");
  assert.equal(byCode.ZERO_PAID_SPEND,"locally_verified");
  assert.equal(byCode.BUFFER_ACCOUNT_INVENTORY,"locally_verified");
  assert.equal(byCode.EXTERNAL_DUPLICATES,"locally_verified");
  assert.equal(byCode.METRICOOL_COVERAGE,"externally_unverified");
  assert.equal(byCode.EXCLUSIVE_EXECUTOR,"blocked");
  assert.equal(byCode.CHATGPT_AUTOMATION_PAUSED,"externally_unverified");
  assert.equal(byCode.HANDOVER_EVIDENCE,"blocked");
  assert.equal(byCode.AUTHENTICATED_ROLE_SESSIONS,"externally_unverified");
  assert.equal(checks.locallyVerified,4);
  assert.equal(checks.blocked,2);
  assert.equal(checks.externallyUnverified,3);
  assert.equal(checks.canSwitchPublisher,false);
  assert.equal(checks.canDispatch,false);
  assert.equal(checks.productionCertified,false);
  assert.equal(checks.completeProviderCoverage,false);
});

test("phase 34: even a backend status and existing database attestation cannot self-certify production",()=>{
  const handover={...chatgpt,active_executor:"backend",backend_ready:true,
    handover_attested:true,evidence_valid_until:"2026-11-05T18:15:00Z"};
  const report=assessHandoverReadiness(handover,buffer,at,true,null,crosscheck);
  const checks=buildHandoverChecklist(handover,report,policy,summary,true);
  assert.equal(checks.checks.find(x=>x.code==="HANDOVER_EVIDENCE").status,"locally_verified");
  assert.equal(checks.checks.find(x=>x.code==="EXCLUSIVE_EXECUTOR").status,"externally_unverified");
  assert.equal(checks.checks.find(x=>x.code==="CHATGPT_AUTOMATION_PAUSED").status,
    "externally_unverified");
  assert.equal(checks.checks.find(x=>x.code==="METRICOOL_COVERAGE").status,
    "externally_unverified");
  assert.equal(checks.canSwitchPublisher,false);
  assert.equal(checks.canDispatch,false);
});

test("phase 34: missing owner, paid policy, stale Buffer data and suspicious collisions fail closed",()=>{
  const suspicious={...crosscheck,
    warnings:[{jobId:"a",bufferPostId:"b",bufferStatus:"scheduled",reason:"both"}],
    internalLimitReached:true};
  const report=assessHandoverReadiness(chatgpt,{...buffer,truncated:true},
    at,true,null,suspicious);
  const checks=buildHandoverChecklist(chatgpt,report,null,summary,false);
  for(const code of ["OWNER_GATE","ZERO_PAID_SPEND","BUFFER_ACCOUNT_INVENTORY",
    "EXTERNAL_DUPLICATES"]){
    assert.equal(checks.checks.find(x=>x.code===code).status,"blocked");
  }
  assert.equal(checks.canDispatch,false);
  assert.equal(buildHandoverChecklist(chatgpt,report,
    {...policy,paid_spend_allowed:true},summary,true)
    .checks.find(x=>x.code==="ZERO_PAID_SPEND").status,"blocked");
});

test("phase 34: route authenticates owner, reads only guarded RPCs and has no POST cutover",()=>{
  const route=readFileSync(new URL("../app/api/admin/nara-handover-readiness/route.ts",import.meta.url),"utf8");
  const ui=readFileSync(new URL("../app/components/nara-handover-diagnostics.tsx",import.meta.url),"utf8");
  assert.match(route,/GARCILOGA_NARA_QUEUE_ENABLED/);
  assert.match(route,/supabase.auth.getUser\(\)/);
  assert.match(route,/requireOwner\(user.id\)/);
  assert.match(route,/consumeRateLimit\(/);
  assert.match(route,/nara_queue_owner_get_autonomy/);
  assert.match(route,/nara_connector_owner_latest/);
  assert.match(route,/buildHandoverChecklist\(/);
  assert.match(route,/private, no-store/);
  assert.match(ui,/data.checklist.checks.map/);
  assert.match(ui,/Transferencia y publicación del backend: no autorizadas/);
  assert.doesNotMatch(route,/export async function POST|createPost|nara_buffer_claim_next|set_executor/);
});

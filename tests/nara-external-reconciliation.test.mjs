import test from "node:test";
import assert from "node:assert/strict";
import { reconcileExternalPosts, comparableText } from "../lib/nara/external-reconciliation.ts";
import {findAttestedExternalCollisions} from "../lib/nara/external-collision-advisory.ts";
import {readFileSync} from "node:fs";

const at="2026-11-05T12:00:00Z";
const candidate={channel:"linkedin",accountIdentity:"linkedin:garciloga",text:"Café\n Garciloga"};
const full=(provider)=>({provider,channel:"linkedin",accountIdentity:"linkedin:garciloga",
  observedAt:"2026-11-05T11:56:00Z",complete:true});
const scheduled={provider:"buffer",channel:"linkedin",accountIdentity:"linkedin:garciloga",
  externalId:"buffer_post_1",status:"scheduled",observedAt:"2026-11-05T11:56:00Z",
  text:"Cafe\u0301 Garciloga"};

test("requires complete fresh snapshots for all connected providers",()=>{
 const result=reconcileExternalPosts(candidate,[],[full("buffer")],["buffer","metricool"],at);
 assert.deepEqual(result,{status:"missing_coverage",missingProviders:["metricool"]});
 assert.equal(reconcileExternalPosts(candidate,[],[{...full("buffer"),observedAt:"2026-11-05T11:00:00Z"}],["buffer"],at).status,"missing_coverage");
 assert.equal(reconcileExternalPosts(candidate,[],[{...full("buffer"),complete:false}],["buffer"],at).status,"missing_coverage");
});
test("same canonical account is recognized across providers",()=>{
 const result=reconcileExternalPosts(candidate,[{...scheduled,provider:"metricool",externalId:"m1"}],
   [full("buffer"),full("metricool")],["buffer","metricool"],at);
 assert.equal(result.status,"possible_duplicate");
 assert.equal(result.matches[0].provider,"metricool");
 assert.equal(comparableText(" Cafe\u0301 \r\n GARCILOGA "),comparableText(candidate.text));
});
test("different social account, cancelled post or different network is not a duplicate",()=>{
 const result=reconcileExternalPosts(candidate,[
  {...scheduled,accountIdentity:"linkedin:another"},
  {...scheduled,status:"cancelled"},
  {...scheduled,channel:"facebook"}
 ],[full("buffer")],["buffer"],at);
 assert.equal(result.status,"manual_review_required");
});
test("no-match is not authorization to dispatch",()=>{
 assert.deepEqual(reconcileExternalPosts(candidate,[],[full("buffer")],["buffer"],at),
   {status:"manual_review_required",matches:[]});
 assert.throws(()=>reconcileExternalPosts(candidate,[],[],[],at),/INVALID_RECONCILIATION_CONTEXT/);
});

const observationFence=readFileSync(new URL(
  "../supabase/migrations/20261105161000_nara_editorial_external_collision_fence.sql",
  import.meta.url
),"utf8");
const editorialApi=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");
const editorialUI=readFileSync(new URL("../app/components/nara-editorial-ideas.tsx",import.meta.url),"utf8");

test("phase 22: attested observations show cross-provider text and time-slot warnings",()=>{
  const jobs=[
    {id:"a1",account_identity:"linkedin:garciloga",preview_text:"Hola  Garciloga",
     due_at:"2026-11-09T18:00:00Z",status:"draft"},
    {id:"a2",account_identity:"facebook:garciloga",preview_text:"Otro contenido",
     due_at:"2026-11-09T18:00:00Z",status:"scheduled"}
  ];
  const external=[
    {provider:"metricool",external_post_id:"remote1",remote_label:"PENDING",
     account_identity:"linkedin:garciloga",reported_text:"hola garciloga",
     due_at:"2026-11-09T18:20:00Z",observed_at:"2026-11-05T16:00:00Z"},
    {provider:"buffer",external_post_id:"remote2",remote_label:"scheduled",
     account_identity:"facebook:garciloga",reported_text:"Completamente distinto",
     due_at:"2026-11-09T17:50:00Z",observed_at:"2026-11-05T16:00:00Z"}
  ];
  const result=findAttestedExternalCollisions(jobs,external);
  assert.equal(result.warnings.length,2);
  assert.deepEqual(result.warnings.map(w=>w.reason),["both","nearby_schedule"]);
  assert.equal(result.providerCoverageComplete,false);
  assert.equal(result.authorizesPublishing,false);
  assert.equal(result.source,"chatgpt_connector_attested");
});
test("phase 22: cancellations, account isolation, completed jobs do not create false collision",()=>{
  const jobs=[
    {id:"done",account_identity:"linkedin:garciloga",preview_text:"Café",
     due_at:"2026-11-09T18:00:00Z",status:"published"},
    {id:"draft",account_identity:"linkedin:garciloga",preview_text:"Café",
     due_at:"2026-11-09T18:00:00Z",status:"draft"}
  ];
  const observations=[
    {provider:"buffer",external_post_id:"cancel",remote_label:"CANCELLED",
     account_identity:"linkedin:garciloga",reported_text:"Café",
     due_at:"2026-11-09T18:00:00Z",observed_at:"2026-11-05T16:00:00Z"},
    {provider:"metricool",external_post_id:"other-account",remote_label:"PENDING",
     account_identity:"linkedin:another",reported_text:"Cafe\u0301",
     due_at:"2026-11-09T18:00:00Z",observed_at:"2026-11-05T16:00:00Z"}
  ];
  const audit=findAttestedExternalCollisions(jobs,observations);
  assert.equal(audit.warnings.length,0);
  assert.equal(audit.authorizesPublishing,false);
  assert.equal(audit.checkedInternalJobs,1);
  assert.throws(()=>findAttestedExternalCollisions({},[]),/INVALID_EXTERNAL_COLLISION_INPUT/);
});
test("phase 22: SQL enforces mandatory handover and blocks latest active external duplicates",()=>{
  for(const required of [
    "nara.block_editorial_external_collision()",
    "before update of status on nara.publication_jobs",
    "new.editorial_idea_id is null",
    "active_executor<>'backend'",
    "v_handover.valid_until<=now()",
    "v_policy.paid_spend_allowed is not false",
    "new.authorization_source<>'standing_policy'",
    "o.observed_at>v_handover.verified_at",
    "distinct on (o.provider,o.account_identity,o.external_post_id)",
    "x.remote_label <> 'CANCELLED'",
    "abs(extract(epoch from (x.due_at-new.due_at)))<=1800",
    "nara_external_post_collision",
    "revoke all on function nara.block_editorial_external_collision()"
  ])assert.ok(observationFence.includes(required),required);
  assert.ok(!observationFence.includes("createPost"));
  assert.ok(!observationFence.includes("http_post"));
});
test("phase 22: owner UI warns but never treats clean attested data as authorization",()=>{
  assert.ok(editorialApi.includes("nara_connector_owner_latest"));
  assert.ok(editorialApi.includes("findAttestedExternalCollisions"));
  assert.ok(editorialUI.includes("externalCollisionAudit.warnings"));
  assert.ok(editorialUI.includes("Esto NO autoriza programar"));
});


test("phase 24: later cancellation supersedes scheduled, without hiding other active posts",()=>{
  const job={id:"job123",account_identity:"linkedin:garciloga",preview_text:"Decisiones para crecer",
    due_at:"2026-11-09T18:00:00Z",status:"draft"};
  const observation={provider:"metricool",external_post_id:"remote123",remote_label:"PENDING",
    account_identity:"linkedin:garciloga",reported_text:"Decisiones para crecer",
    due_at:"2026-11-09T18:10:00Z",observed_at:"2026-11-05T11:30:00Z"};
  const audit=findAttestedExternalCollisions([job],[
    observation,{...observation,remote_label:"CANCELLED",observed_at:"2026-11-05T11:45:00Z"}
  ],20,"2026-11-05T12:00:00Z");
  assert.equal(audit.warnings.length,0);
  assert.equal(audit.supersededObservations,1);
  assert.equal(audit.checkedExternalObservations,0);
  assert.equal(audit.providerCoverageComplete,false);
  assert.equal(audit.authorizesPublishing,false);
});
test("phase 24: an old cancellation cannot hide a more recent scheduled post",()=>{
  const job={id:"job321",account_identity:"linkedin:garciloga",preview_text:"Nueva propuesta",
    due_at:"2026-11-09T18:00:00Z",status:"draft"};
  const observation={provider:"buffer",external_post_id:"remote321",
    account_identity:"linkedin:garciloga",reported_text:"Nueva propuesta",
    due_at:"2026-11-09T18:00:00Z",observed_at:"2026-11-05T11:45:00Z",
    remote_label:"scheduled"};
  const audit=findAttestedExternalCollisions([job],[
    observation,{...observation,remote_label:"CANCELLED",observed_at:"2026-11-05T11:00:00Z"}
  ],20,"2026-11-05T12:00:00Z");
  assert.equal(audit.warnings.length,1);
  assert.equal(audit.warnings[0].reason,"both");
  assert.equal(audit.supersededObservations,1);
});
test("phase 24: ambiguous equal-time status is fail-closed and never silently cancelled",()=>{
  const job={id:"job2",account_identity:"linkedin:garciloga",preview_text:"Prisma",
    due_at:"2026-11-09T18:00:00Z",status:"draft"};
  const base={provider:"buffer",external_post_id:"remote2",
    account_identity:"linkedin:garciloga",reported_text:"Prisma",
    due_at:"2026-11-09T18:00:00Z",observed_at:"2026-11-05T11:59:00Z"};
  const audit=findAttestedExternalCollisions([job],[
    {...base,remote_label:"scheduled"},{...base,remote_label:"CANCELLED"}
  ],20,"2026-11-05T12:00:00Z");
  assert.equal(audit.warnings.length,1);
  assert.equal(audit.checkedExternalObservations,1);
});
test("phase 24: stale, invalid future and capped evidence explicitly mark insufficient coverage",()=>{
  const job={id:"job3",account_identity:"linkedin:garciloga",preview_text:"Una idea",
    due_at:"2026-11-09T18:00:00Z",status:"draft"};
  const make=(i)=>({provider:"buffer",external_post_id:"remote"+i,
    account_identity:"linkedin:garciloga",reported_text:"Otra idea",
    due_at:"2026-11-09T19:00:00Z",observed_at:"2026-11-05T11:30:00Z",
    remote_label:"scheduled"});
  const audit=findAttestedExternalCollisions([job],Array.from({length:100},(_,i)=>make(i)),
    20,"2026-11-05T12:00:00Z");
  assert.equal(audit.observationLimitReached,true);
  assert.equal(audit.staleObservations,100);
  assert.equal(audit.checkedExternalObservations,100);
  assert.equal(audit.warnings.length,0);
  assert.equal(audit.authorizesPublishing,false);
  const future=findAttestedExternalCollisions([job],[{
    ...make(1),observed_at:"2026-11-05T12:02:00Z"
  }],20,"2026-11-05T12:00:00Z");
  assert.equal(future.invalidRows,1);
  assert.equal(future.checkedExternalObservations,0);
  assert.throws(()=>findAttestedExternalCollisions([job],[],20,"invalid"),
    /INVALID_EXTERNAL_COLLISION_TIME/);
});
test("phase 24: editorial read view exposes age and truncation without permission escalation",()=>{
  assert.match(editorialApi,/findAttestedExternalCollisions\(/);
  assert.match(editorialApi,/observations\.data,20,now\.toISOString\(\)/);
  assert.match(editorialUI,/externalCollisionAudit\.staleObservations/);
  assert.match(editorialUI,/externalCollisionAudit\.observationLimitReached/);
  assert.match(editorialUI,/La agenda externa puede estar incompleta/);
});

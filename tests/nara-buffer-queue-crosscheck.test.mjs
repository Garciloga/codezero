import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {crosscheckBufferWithNaraQueue} from "../lib/nara/buffer-queue-crosscheck.ts";
import {assessHandoverReadiness} from "../lib/nara/handover-readiness.ts";

const now="2026-11-05T18:00:00Z";
const channelId="6aebe4a5e29c69a17167edfc";
const identity="linkedin:garciloga";
const inventory=(posts,rest={})=>({
  provider:"buffer",channelId,readOnly:true,observedAt:now,
  pageCount:1,complete:true,posts,crossProviderCoverageComplete:false,...rest
});
const post=(id,text,status="scheduled",dueAt="2026-11-09T18:00:00Z")=>({
  id,text,status,dueAt,sentAt:null,channelId
});
const job=(id,text,dueAt="2026-11-09T18:00:00Z",rest={})=>({
  id,account_identity:identity,channel:"linkedin",preview_text:text,
  status:"draft",due_at:dueAt,...rest
});
const base={
  active_executor:"chatgpt",backend_ready:false,handover_attested:false,
  evidence_valid_until:null,external_weekly_posts:null,evidence_week:null
};

test("phase 30: detects normalized text and nearby times from the actual Buffer channel",()=>{
  const audit=crosscheckBufferWithNaraQueue(
    inventory([
      post("remote1","Cafe\u0301 Garciloga"),
      post("remote2","Diferente","sending","2026-11-09T18:30:00Z"),
      post("remote3","Borrador externo","draft",null)
    ]),
    [job("nara1","Café Garciloga"),job("nara2","Otra idea"),
      job("nara3","Borrador externo","2026-11-10T19:00:00Z")],
    identity,now
  );
  assert.deepEqual(audit.warnings.map(x=>x.reason),
    ["both","nearby_schedule","nearby_schedule","nearby_schedule","same_content"]);
  assert.equal(audit.checkedJobs,3);
  assert.equal(audit.checkedBufferPosts,3);
  assert.equal(audit.inventoryCompleteAndFresh,true);
  assert.equal(audit.authorizesPublishing,false);
  assert.equal(audit.zeroCollisionVerified,false);
  assert.equal(audit.crossProviderCoverageComplete,false);
});

test("phase 30: isolates tenants and excludes completed internal jobs",()=>{
  const audit=crosscheckBufferWithNaraQueue(
    inventory([post("remote","Garciloga")]),[
      job("other-account","Garciloga",undefined,{account_identity:"linkedin:another"}),
      job("other-network","Garciloga",undefined,{channel:"facebook"}),
      job("completed","Garciloga",undefined,{status:"published"}),
      job("cancelled","Garciloga",undefined,{status:"cancelled"})
    ],identity,now);
  assert.equal(audit.checkedJobs,0);
  assert.equal(audit.warnings.length,0);
  assert.equal(audit.authorizesPublishing,false);
});

test("phase 30: capped warnings and 100-job ceiling are flagged as incomplete",()=>{
  const audit=crosscheckBufferWithNaraQueue(inventory([
    post("a","Texto"),post("b","Texto")
  ]),Array.from({length:100},(_,i)=>job("nara"+i,"Texto")),
  identity,now,1);
  assert.equal(audit.internalLimitReached,true);
  assert.equal(audit.warnings.length,1);
  assert.equal(audit.warningsTruncated,true);
  assert.equal(audit.checkedJobs,100);
  assert.equal(audit.zeroCollisionVerified,false);
});

test("phase 30: stale/partial external data, undated posts and malformed jobs fail closed",()=>{
  const posts=[post("a","Texto","scheduled",null)];
  const audit=crosscheckBufferWithNaraQueue(
    inventory(posts,{complete:false,observedAt:"2026-11-04T18:00:00Z"}),
    [job("bad",null)],identity,now);
  assert.equal(audit.inventoryCompleteAndFresh,false);
  assert.equal(audit.undatedBufferPosts,1);
  assert.equal(audit.invalidJobs,1);
  assert.equal(audit.authorizesPublishing,false);
  assert.throws(()=>crosscheckBufferWithNaraQueue(inventory([
    post("same","Uno"),post("same","Dos")
  ]),[],identity,now),/BUFFER_QUEUE_UNTRUSTED_INVENTORY/);
  assert.throws(()=>crosscheckBufferWithNaraQueue(inventory([]),[],"facebook:wrong",now),
    /INVALID_BUFFER_QUEUE_CONTEXT/);
});

test("phase 30: handover diagnostics report collisions as blockers but never switch publisher",()=>{
  const audit=crosscheckBufferWithNaraQueue(inventory([
    post("remote","Contenido")
  ]),[job("job1","Contenido")],identity,now);
  const readiness=assessHandoverReadiness(base,null,now,true,null,audit);
  assert.equal(readiness.bufferQueueCrosscheck.warnings.length,1);
  assert.ok(readiness.missingChecks.some(x=>x.includes("duplicadas")));
  assert.equal(readiness.canAutomaticallyRenewHandover,false);
  assert.equal(readiness.publishingAllowedByThisDiagnostic,false);
});

test("phase 30: owner authenticated endpoint uses read-only Buffer and bounded internal RPC",()=>{
  const api=readFileSync(new URL("../app/api/admin/nara-handover-readiness/route.ts",import.meta.url),"utf8");
  const ui=readFileSync(new URL("../app/components/nara-handover-diagnostics.tsx",import.meta.url),"utf8");
  assert.match(api,/requireOwner\(user\.id\)/);
  assert.match(api,/nara_queue_owner_list/);
  assert.match(api,/p_limit:100/);
  assert.match(api,/crosscheckBufferWithNaraQueue/);
  assert.match(api,/Cache-Control":"private, no-store"/);
  assert.match(ui,/bufferQueueCrosscheck\.warnings/);
  assert.match(ui,/Ningún resultado de esta pantalla/);
  assert.doesNotMatch(api,/export async function POST|createPost|nara_buffer_claim_next|set_executor/);
});

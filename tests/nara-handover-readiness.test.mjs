import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assessHandoverReadiness} from "../lib/nara/handover-readiness.ts";

const at="2026-11-05T18:00:00Z";
const base={
  active_executor:"chatgpt",
  backend_ready:false,
  handover_attested:false,
  evidence_valid_until:null,
  external_weekly_posts:null,
  evidence_week:null
};
const buffer={
  observedAt:"2026-11-05T17:59:00Z",
  accountIdentity:"linkedin:garciloga",
  channelId:"6aebe4a5e29c69a17167edfc",
  totalPosts:12,scheduledPosts:3,sentPosts:8,errorPosts:1,truncated:false
};
test("even a complete Buffer read cannot pretend Metricool or ChatGPT automation was checked",()=>{
 const result=assessHandoverReadiness(base,buffer,at,true);
 assert.equal(result.providerReadStatus,"available");
 assert.equal(result.canAutomaticallyRenewHandover,false);
 assert.equal(result.publishingAllowedByThisDiagnostic,false);
 assert.equal(result.metricoolDirectRead,"unavailable_from_backend");
 assert.equal(result.chatgptAutomationDisabled,"not_verified_from_backend");
 assert.ok(result.missingChecks.some(x=>x.includes("Metricool")));
 assert.ok(result.missingChecks.some(x=>x.includes("ChatGPT")));
});
test("missing credentials, partial pages, outdated and future observations fail closed",()=>{
 assert.equal(assessHandoverReadiness(base,null,at,false).providerReadStatus,"disabled");
 assert.equal(assessHandoverReadiness(base,null,at,true).providerReadStatus,"unavailable");
 assert.equal(assessHandoverReadiness(base,{...buffer,truncated:true},at,true).providerReadStatus,"incomplete");
 assert.equal(assessHandoverReadiness(base,{...buffer,observedAt:"2026-11-04T00:00:00Z"},at,true).providerReadStatus,"incomplete");
 assert.equal(assessHandoverReadiness(base,{...buffer,observedAt:"2026-11-06T00:00:00Z"},at,true).providerReadStatus,"incomplete");
 assert.throws(()=>assessHandoverReadiness(base,buffer,"bad-time",true),/INVALID_HANDOVER_TIME/);
});
test("expired evidence and even a valid attestation never override unavailable provider coverage",()=>{
 const valid={...base,active_executor:"backend",backend_ready:true,
   handover_attested:true,evidence_valid_until:"2026-11-05T18:10:00Z"};
 const report=assessHandoverReadiness(valid,buffer,at,true);
 assert.equal(report.evidenceCurrentlyValid,true);
 assert.equal(report.publishingAllowedByThisDiagnostic,false);
 assert.equal(report.canAutomaticallyRenewHandover,false);
 assert.equal(assessHandoverReadiness({...valid,
   evidence_valid_until:"2026-11-05T17:59:00Z"},buffer,at,true).evidenceCurrentlyValid,false);
});
test("read-only diagnostic is authenticated as owner and never issues any publish/write RPC",()=>{
 const route=readFileSync(new URL("../app/api/admin/nara-handover-readiness/route.ts",import.meta.url),"utf8");
 const desk=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/components/nara-handover-diagnostics.tsx",import.meta.url),"utf8");
 assert.match(route,/GARCILOGA_NARA_QUEUE_ENABLED/);
 assert.match(route,/supabase\.auth\.getUser\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/nara_queue_owner_handover_status/);
 assert.match(route,/GARCILOGA_NARA_BUFFER_READ_ENABLED/);
 assert.match(route,/readBufferFullInventory/);
 assert.match(route,/Cache-Control":"private, no-store"/);
 assert.doesNotMatch(route,/export async function POST|nara_buffer_claim_next|createPost|set_executor/);
 assert.match(desk,/NaraHandoverDiagnostics/);
 assert.match(ui,/Metricool/);
 assert.match(ui,/renovación autónoma/);
});

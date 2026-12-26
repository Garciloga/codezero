import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reconcileNaraDraftsWithExternal} from "../lib/nara/phase2-draft-reconciliation.ts";

const now="2026-11-06T06:45:00.000Z";
const draft={
 id:"draft-1",provider:"metricool",channel:"facebook",
 account_identity:"facebook:642226079584431",status:"draft",
 due_at:"2026-11-11T18:00:00.000Z",preview_text:"Teams grow when they learn together."
};
const remote={
 provider:"metricool",channel:"facebook",
 account_identity:"facebook:642226079584431",
 external_post_id:"remote-1",remote_label:"PENDING",
 due_at:"2026-11-11T18:15:00.000Z",observed_at:now,
 reported_text:"An unrelated campaign."
};
const audit=(jobs=[draft],rows=[remote],date=now)=>
 reconcileNaraDraftsWithExternal(jobs,rows,date);

test("phase2: same account and a <=30-minute remote slot produce a warning",()=>{
 const r=audit();
 assert.equal(r.checkedJobs,1);
 assert.equal(r.checkedExternalPosts,1);
 assert.equal(r.drafts[0].status,"potential_collision");
 assert.equal(r.drafts[0].possibleCollisions[0].reason,"nearby_schedule");
 assert.equal(r.drafts[0].externallyScheduledSameWeek,1);
 assert.equal(r.publishingAuthorized,false);
 assert.equal(r.schedulingAuthorized,false);
 assert.equal(r.providerCoverageComplete,false);
 assert.equal(r.handoverCertified,false);
});

test("phase2: same content across providers and on a different day remains a collision",()=>{
 const r=audit([],[remote]); // no internal job, no approval possible
 assert.equal(r.drafts.length,0);
 const cross=audit([draft],[{...remote,provider:"buffer",
   due_at:"2026-11-10T15:30:00Z",
   reported_text:"Teams grow when they learn together."}]);
 assert.equal(cross.drafts[0].status,"potential_collision");
 assert.equal(cross.drafts[0].possibleCollisions[0].reason,"same_content");
});

test("phase2: another social account cannot masquerade as a matching identity",()=>{
 const r=audit([draft],[{...remote,account_identity:"facebook:another-company",
   due_at:draft.due_at,reported_text:draft.preview_text}]);
 assert.equal(r.drafts[0].status,"unverified");
 assert.equal(r.drafts[0].possibleCollisions.length,0);
});

test("phase2: fresh same-account evidence without a match never authorizes publishing",()=>{
 const r=audit([draft],[{...remote,due_at:"2026-11-10T15:30:00Z"}]);
 assert.equal(r.drafts[0].status,"no_match_observed");
 assert.equal(r.publishingAuthorized,false);
 assert.equal(r.providerCoverageComplete,false);
 assert.equal(r.source,"chatgpt_connector_attested");
});

test("phase2: old, missing-text or absent provider observations fail closed",()=>{
 const old=audit([draft],[{...remote,observed_at:"2026-11-06T06:00:00Z",
   due_at:"2026-11-10T15:30:00Z"}]);
 assert.equal(old.drafts[0].status,"unverified");
 assert.equal(old.drafts[0].staleObservations,1);
 const missing=audit([draft],[{...remote,reported_text:null,
   due_at:"2026-11-10T15:30:00Z"}]);
 assert.equal(missing.drafts[0].status,"unverified");
 assert.equal(missing.drafts[0].missingRemoteText,1);
 assert.equal(audit([draft],[]).drafts[0].status,"unverified");
});

test("phase2: latest remote revision wins; tied cancellation cannot conceal active post",()=>{
 const past={...remote,remote_label:"CANCELLED",
   observed_at:"2026-11-06T06:44:00Z"};
 const r=audit([draft],[past,remote]);
 assert.equal(r.checkedExternalPosts,1);
 assert.equal(r.ignoredSupersededRows,1);
 assert.equal(r.drafts[0].status,"potential_collision");
 const tie=audit([draft],[remote,{...remote,remote_label:"CANCELLED"}]);
 assert.equal(tie.drafts[0].status,"potential_collision");
});

test("phase2: malformed or excessive evidence cannot become complete coverage",()=>{
 assert.throws(()=>audit([draft],new Array(101).fill(remote)),/INVALID_INPUT/);
 const r=audit([draft],[{...remote,observed_at:"not-a-date"}]);
 assert.equal(r.invalidRows,1);
 assert.equal(r.drafts[0].status,"unverified");
});

test("phase2: admin route is owner authenticated, GET-only and the UI explains limits",()=>{
 const route=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/components/nara-editorial-ideas.tsx",import.meta.url),"utf8");
 const publicator=readFileSync(new URL("../app/api/cron/nara-buffer-publish/route.ts",import.meta.url),"utf8");
 assert.match(route,/supabase.auth.getUser\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/reconcileNaraDraftsWithExternal\(/);
 assert.match(route,/phase2Reconciliation/);
 assert.doesNotMatch(route,/export async function POST/);
 assert.match(ui,/Conciliación por borrador/);
 assert.match(ui,/Ningún resultado habilita publicaciones/);
 assert.match(publicator,/GARCILOGA_NARA_BUFFER_PUBLISH_ENABLED/);
});

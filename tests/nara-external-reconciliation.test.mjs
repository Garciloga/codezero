import test from "node:test";
import assert from "node:assert/strict";
import { reconcileExternalPosts, comparableText } from "../lib/nara/external-reconciliation.ts";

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

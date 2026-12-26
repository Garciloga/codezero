import test from "node:test";
import assert from "node:assert/strict";
import { transitionPublication } from "../lib/nara/publication-approval.ts";
const now = "2026-11-05T12:00:00Z";
const start = {id:"one",workspaceId:"w",channel:"linkedin",accountId:"a",
 provider:"buffer",contentHash:"a".repeat(64),revision:1,status:"draft",dueAt:now,attempts:0};
const owner = {userId:"human-owner",workspaceId:"w",role:"owner",authenticated:true};
function repo(initial=start) {
 let stored={...initial}, audit=[];
 return {audit, get:async(workspace,id)=>stored.workspaceId===workspace&&id===stored.id?{...stored}:null,
   mutate:async(args)=>{
     if(stored.workspaceId!==args.workspaceId||stored.revision!==args.expectedRevision||stored.status!==args.expectedStatus)
       throw new Error("write_conflict");
     audit.push({event:args.event,actorId:args.actorId,revision:args.replacement.revision});
     stored={...args.replacement};return {...stored};
   }};
}
test("viewer, wrong tenant and non-owner cannot approve",async()=>{
 const r=repo({ ...start,status:"pending_approval"});
 await assert.rejects(transitionPublication(r,{...owner,role:"admin"},"w","one","approve",now),/owner_approval_required/);
 await assert.rejects(transitionPublication(r,{...owner,workspaceId:"other"},"w","one","approve",now),/unauthorized/);
 await assert.rejects(transitionPublication(r,{...owner,role:"viewer"},"w","one","submit",now),/insufficient_role/);
 assert.equal(r.audit.length,0);
});
test("requires human owner approval and auditable CAS mutation",async()=>{
 const r=repo();
 await transitionPublication(r,owner,"w","one","submit",now);
 await transitionPublication(r,owner,"w","one","approve",now);
 const scheduled=await transitionPublication(r,owner,"w","one","schedule",now);
 assert.equal(scheduled.status,"scheduled");
 assert.deepEqual(r.audit.map(x=>x.event),["submit","approve","schedule"]);
});
test("revision resets authorization",async()=>{
 const r=repo();
 await transitionPublication(r,owner,"w","one","submit",now);
 await transitionPublication(r,owner,"w","one","approve",now);
 const edited=await transitionPublication(r,owner,"w","one","revise",now,{contentHash:"b".repeat(64),dueAt:now});
 assert.equal(edited.approvedBy,undefined);
 assert.equal(edited.revision,2);
 await assert.rejects(transitionPublication(r,owner,"w","one","schedule",now),/not_approved/);
});
test("reject returns draft without approval",async()=>{
 const r=repo({...start,status:"pending_approval"});
 const rejected=await transitionPublication(r,owner,"w","one","reject",now);
 assert.equal(rejected.status,"draft");
});

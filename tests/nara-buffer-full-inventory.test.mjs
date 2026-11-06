import test from "node:test";
import assert from "node:assert/strict";
import {readBufferFullInventory} from "../lib/nara/buffer-full-inventory.ts";
import {auditBufferWeek} from "../lib/nara/buffer-weekly-audit.ts";
import {readFileSync} from "node:fs";
const config={
  organizationId:"6aebe46b95256ef5ab1d9eba",
  channelId:"6aebe4a5e29c69a17167edfc",
  apiKey:"qa-only-fake-key"
};
const post=(id,status="scheduled",overrides={})=>({
  id,text:"Garciloga "+id,channelId:config.channelId,status,
  dueAt:"2026-11-09T15:00:00Z",sentAt:null,...overrides
});
const page=(posts,more=false,cursor=null)=>({
  data:{posts:{edges:posts.map(node=>({node})),
    pageInfo:{hasNextPage:more,endCursor:cursor}}}
});
const response=(data,status=200)=>new Response(JSON.stringify(data),{
  status,headers:{"content-type":"application/json"}
});

test("bounded read includes all six Buffer lifecycle statuses without provider mutation",async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});
  return response(page([
    post("a","draft"),post("b","needs_approval"),post("c","scheduled"),
    post("d","sending"),post("e","sent"),post("f","error")
  ]));
 };
 const result=await readBufferFullInventory(config,"2026-11-05T12:00:00Z",fetcher);
 assert.equal(result.complete,true);
 assert.equal(result.posts.length,6);
 assert.equal(result.pageCount,1);
 assert.equal(result.crossProviderCoverageComplete,false);
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,"https://api.buffer.com");
 assert.equal(calls[0].options.method,"POST");
 assert.equal(calls[0].options.cache,"no-store");
 assert.equal(calls[0].options.headers.Authorization,"Bearer "+config.apiKey);
 assert.match(JSON.parse(calls[0].options.body).query,/draft,needs_approval,scheduled,sending,sent,error/);
 assert.doesNotMatch(JSON.parse(calls[0].options.body).query,/createPost|deletePost|editPost/);
 assert.equal(JSON.stringify(result).includes(config.apiKey),false);
});
test("five-page ceiling reports incomplete instead of silently authorizing a transfer",async()=>{
 let n=0;
 const fetcher=async()=>response(page([post("p"+(++n))],true,"cursor"+n));
 const result=await readBufferFullInventory(config,"2026-11-05T12:00:00Z",fetcher);
 assert.equal(result.pageCount,5);
 assert.equal(result.posts.length,5);
 assert.equal(result.complete,false);
});
test("duplicate IDs, account mismatch, bad enum and GraphQL failures are rejected",async()=>{
 for(const payload of [
  page([post("same"),post("same")]),
  page([post("bad","sent",{channelId:"another"})]),
  page([post("bad","published")]),
  {errors:[{message:"not authorized"}],data:null}
 ]){
  await assert.rejects(()=>readBufferFullInventory(config,"2026-11-05T12:00:00Z",
    async()=>response(payload)));
 }
});
test("unsafe cursor or malformed result cannot produce complete coverage",async()=>{
 const bad=page([post("a")],true,'malicious"cursor');
 await assert.rejects(()=>readBufferFullInventory(config,"2026-11-05T12:00:00Z",
   async()=>response(bad)),/BUFFER_INVENTORY_PAGINATION_UNSAFE/);
 await assert.rejects(()=>readBufferFullInventory(config,"2026-11-05T12:00:00Z",
   async()=>response({data:{posts:{edges:[],pageInfo:{}}}})),/BUFFER_INVENTORY_INVALID/);
 await assert.rejects(()=>readBufferFullInventory(config,"2026-11-05T12:00:00Z",
   async()=>response({},503)),/BUFFER_INVENTORY_UNAVAILABLE/);
});

test("phase 26: buffer inventory respects Mexico City Monday boundary and delivery states",()=>{
 const inventory={
   provider:"buffer",channelId:config.channelId,readOnly:true,
   observedAt:"2026-11-05T18:00:00Z",pageCount:1,complete:true,
   crossProviderCoverageComplete:false,
   posts:[
     post("sun","scheduled",{dueAt:"2026-11-09T05:59:59Z"}),
     post("mon","scheduled",{dueAt:"2026-11-09T06:00:00Z"}),
     post("wed","sending",{dueAt:"2026-11-11T16:00:00Z"}),
     post("delivered","sent",{dueAt:"2026-11-02T18:00:00Z",sentAt:"2026-11-09T18:00:00Z"}),
     post("draft","draft",{dueAt:"2026-11-09T16:00:00Z"})
   ]
 };
 const thisWeek=auditBufferWeek(inventory,"2026-11-02","2026-11-05T18:02:00Z");
 const next=auditBufferWeek(inventory,"2026-11-09","2026-11-05T18:02:00Z");
 assert.equal(thisWeek.queuedOrSent,1);
 assert.equal(next.scheduled,1);
 assert.equal(next.sending,1);
 assert.equal(next.sent,1);
 assert.equal(next.queuedOrSent,3);
 assert.equal(next.maxRemainingWeeklySlotsUpperBound,0);
 assert.equal(next.fullChannelInventory,true);
 assert.equal(next.crossProviderCoverageComplete,false);
 assert.equal(next.publishingAuthorized,false);
});
test("phase 26: missing dates, error posts, stale or partial inventory never certify capacity",()=>{
 const base={
   provider:"buffer",channelId:config.channelId,readOnly:true,
   observedAt:"2026-11-05T18:00:00Z",pageCount:1,complete:true,
   crossProviderCoverageComplete:false,posts:[post("a")]
 };
 assert.equal(auditBufferWeek(base,"2026-11-09","2026-11-05T18:02:00Z")
   .maxRemainingWeeklySlotsUpperBound,2);
 const undated={...base,posts:[post("no-date","scheduled",{dueAt:null})]};
 const u=auditBufferWeek(undated,"2026-11-09","2026-11-05T18:02:00Z");
 assert.equal(u.undatedActivePosts,1);
 assert.equal(u.maxRemainingWeeklySlotsUpperBound,null);
 assert.equal(auditBufferWeek({...base,complete:false},"2026-11-09","2026-11-05T18:02:00Z")
   .fullChannelInventory,false);
 assert.equal(auditBufferWeek(base,"2026-11-09","2026-11-05T18:20:00Z")
   .fullChannelInventory,false);
 assert.equal(auditBufferWeek({...base,posts:[post("e","error")]},"2026-11-09","2026-11-05T18:02:00Z")
   .maxRemainingWeeklySlotsUpperBound,null);
 assert.throws(()=>auditBufferWeek(base,"2026-11-10","2026-11-05T18:02:00Z"),/INVALID_BUFFER_WEEK/);
});
test("phase 26: owner-only read endpoint displays Buffer weekly counts, never dispatches",()=>{
 const route=readFileSync(new URL("../app/api/admin/nara-handover-readiness/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/components/nara-handover-diagnostics.tsx",import.meta.url),"utf8");
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/auditBufferWeek\(snapshot,mexicoWeekStart\(now\)/);
 assert.match(route,/auditBufferWeek\(snapshot,mexicoWeekStart\(new Date/);
 assert.match(ui,/bufferWeekAudits\.map/);
 assert.match(ui,/Ni siquiera una lectura completa de Buffer/);
 assert.doesNotMatch(route,/createPost|nara_buffer_claim_next|set_executor/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readBufferFullInventory} from "../lib/nara/buffer-full-inventory.ts";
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

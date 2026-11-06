import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readBufferPosts,validateBufferReadConfig} from "../lib/nara/buffer-readonly.ts";

const config={
  organizationId:"6aebe46b95256ef5ab1d9eba",
  channelId:"6aebe4a5e29c69a17167edfc",
  apiKey:"test-only-secret-not-real"
};
const post=(n,status="scheduled")=>({
  node:{id:"remote-"+n,channelId:config.channelId,status,
    text:"Original Garciloga post "+n,
    dueAt:"2026-11-09T15:00:00Z",createdAt:"2026-11-05T12:00:00Z",
    sentAt:status==="sent"?"2026-11-09T15:00:00Z":null}
});
const page=(rows,hasNextPage=false,endCursor=null)=>
 ({data:{posts:{edges:rows,pageInfo:{hasNextPage,endCursor}}}});
const respond=(obj,status=200)=>new Response(JSON.stringify(obj),
 {status,headers:{"Content-Type":"application/json"}});

test("only posts read via trusted Buffer HTTPS endpoint and bearer auth",async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});
  return respond(page([post(1),post(2,"sent")]));
 };
 const result=await readBufferPosts(config,fetcher,"2026-11-05T13:00:00Z");
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,"https://api.buffer.com");
 assert.equal(calls[0].options.method,"POST");
 assert.equal(calls[0].options.cache,"no-store");
 assert.equal(calls[0].options.headers.Authorization,"Bearer "+config.apiKey);
 assert.match(JSON.parse(calls[0].options.body).query,/status: \[scheduled, sent, error\]/);
 assert.equal(result.posts.length,2);
 assert.equal(result.pageCount,1);
 assert.equal(result.truncated,false);
 assert.equal(result.crossProviderCoverageComplete,false);
 assert.equal(JSON.stringify(result).includes(config.apiKey),false);
});
test("follows pagination and preserves incomplete result when four pages exhausted",async()=>{
 let n=0;
 const fetcher=async()=>respond(page([post(++n)],true,"cursor"+n));
 const result=await readBufferPosts(config,fetcher);
 assert.equal(result.pageCount,4);
 assert.equal(result.posts.length,4);
 assert.equal(result.truncated,true);
 assert.equal(result.crossProviderCoverageComplete,false);
});
test("rejects missing account identity and unsafe cursor",async()=>{
 assert.throws(()=>validateBufferReadConfig({...config,channelId:"'} mutation { publish"}),/BUFFER_CONFIG_INVALID/);
 assert.throws(()=>validateBufferReadConfig({...config,apiKey:"bad\nheader"}),/BUFFER_CONFIG_INVALID/);
 const badCursor=async()=>respond(page([post(1)],true,'invalid"cursor'));
 await assert.rejects(()=>readBufferPosts(config,badCursor),/BUFFER_PAGINATION_UNSAFE/);
});
test("rejects cross-account data, duplicates and GraphQL errors",async()=>{
 const wrong=async()=>respond(page([{node:{...post(1).node,channelId:"another-account"}}]));
 await assert.rejects(()=>readBufferPosts(config,wrong),/BUFFER_POST_UNTRUSTED/);
 const duplicates=async()=>respond(page([post(1),post(1)]));
 await assert.rejects(()=>readBufferPosts(config,duplicates),/BUFFER_POST_UNTRUSTED/);
 const graphql=async()=>respond({errors:[{message:"Unauthorised"}],data:null});
 await assert.rejects(()=>readBufferPosts(config,graphql),/BUFFER_RESPONSE_INVALID/);
});
test("hard errors on failed or malformed responses; no silent success",async()=>{
 await assert.rejects(()=>readBufferPosts(config,async()=>respond({},503)),/BUFFER_READ_FAILED/);
 await assert.rejects(()=>readBufferPosts(config,async()=>respond({data:{posts:{edges:[],pageInfo:{}}}})),/BUFFER_RESPONSE_INVALID/);
});
test("route requires real owner session and only allows server-configured channels",()=>{
 const route=readFileSync(new URL("../app/api/admin/nara-buffer/route.ts",import.meta.url),"utf8");
 const desk=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/components/nara-buffer-monitor.tsx",import.meta.url),"utf8");
 assert.match(route,/GARCILOGA_NARA_BUFFER_READ_ENABLED/);
 assert.match(route,/GARCILOGA_NARA_BUFFER_API_KEY/);
 assert.match(route,/createServerSupabase\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/configuredTargets/);
 assert.match(route,/t\.accountId===channelId/);
 assert.match(route,/readBufferPosts\(/);
 assert.match(desk,/NaraBufferMonitor/);
 assert.match(ui,/read-only|Lectura del proveedor/);
 assert.doesNotMatch(route,/export async function POST|publishPostNow|createPost/);
});

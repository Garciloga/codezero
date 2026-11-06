import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  parseBufferPerformancePost,readBufferPerformance,signalsFromBufferPerformance
} from "../lib/nara/buffer-performance.ts";
import {composeEditorialText,planOrganicEditorial} from "../lib/nara/editorial-intelligence.ts";

const at="2026-11-05T13:00:00Z";
const config={organizationId:"6aebe46b95256ef5ab1d9eba",
  channelId:"6aebe4a5e29c69a17167edfc",apiKey:"test-only-not-real-key"};
const target={provider:"buffer",channel:"linkedin",accountId:config.channelId,
  accountIdentity:"linkedin:garciloga",label:"Garciloga LinkedIn"};
const row=(overrides={})=>({
  id:"buffer-post-1",channelId:config.channelId,
  text:composeEditorialText("talent","es","linkedin"),
  metricsUpdatedAt:"2026-11-04T13:00:00Z",
  metrics:[
    {type:"impressions",name:"Impressions",value:170,unit:"count"},
    {type:"reactions",name:"Reactions",value:12,unit:"count"},
    {type:"comments",name:"Comments",value:3,unit:"count"},
    {type:"shares",name:"Shares",value:2,unit:"count"}
  ],...overrides
});
const payload=(items,more=false,endCursor=null)=>({
  data:{posts:{
    edges:items.map(node=>({node})),
    pageInfo:{hasNextPage:more,endCursor}
  }}
});
const respond=data=>new Response(JSON.stringify(data),{
  status:200,headers:{"Content-Type":"application/json"}
});

test("parses actual Buffer metric names without invented values",()=>{
 const parsed=parseBufferPerformancePost(row(),config.channelId,"linkedin",at);
 assert.equal(parsed.topic,"talent");
 assert.equal(parsed.impressions,170);
 assert.equal(parsed.interactions,17);
 assert.equal(parsed.hasUsableRankingSignal,true);
 assert.equal(parsed.metricsUpdatedAt,"2026-11-04T13:00:00Z");
});
test("missing metrics are unknown, not zero, and unrecognized external copy is not Nara-owned",()=>{
 const without=parseBufferPerformancePost(row({metrics:[]}),config.channelId,"linkedin",at);
 assert.equal(without.impressions,null);
 assert.equal(without.interactions,null);
 assert.equal(without.hasUsableRankingSignal,false);
 const external=parseBufferPerformancePost(row({text:"Professional talent talk"}),config.channelId,"linkedin",at);
 assert.equal(external.topic,null);
 assert.equal(external.hasUsableRankingSignal,false);
 const stale=parseBufferPerformancePost(row({metricsUpdatedAt:"2026-09-01T13:00:00Z"}),config.channelId,"linkedin",at);
 assert.equal(stale.hasUsableRankingSignal,false);
});
test("duplicate, negative and fractional metric values fail closed",()=>{
 for(const metrics of [
   [{type:"impressions",value:-2}],
   [{type:"impressions",value:1.1}],
   [{type:"impressions",value:12},{type:"impressions",value:12}],
   [{type:"comments",value:"12"}]
 ]) assert.throws(()=>parseBufferPerformancePost(
   row({metrics}),config.channelId,"linkedin",at),/BUFFER_METRICS_MALFORMED/);
 assert.throws(()=>parseBufferPerformancePost(
   row({channelId:"another"}),config.channelId,"linkedin",at),/BUFFER_PERFORMANCE_UNTRUSTED/);
});
test("reads only HTTPS Buffer GraphQL with sent status and a server bearer",async()=>{
 const calls=[];
 const fetcher=async(url,opts)=>{
  calls.push({url,opts});
  return respond(payload([row()]));
 };
 const snapshot=await readBufferPerformance(config,at,fetcher);
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,"https://api.buffer.com");
 assert.equal(calls[0].opts.method,"POST");
 assert.equal(calls[0].opts.headers.Authorization,"Bearer "+config.apiKey);
 assert.match(JSON.parse(calls[0].opts.body).query,/status: \[sent\]/);
 assert.match(JSON.parse(calls[0].opts.body).query,/metrics \{ type name value unit \}/);
 assert.equal(snapshot.posts.length,1);
 assert.equal(snapshot.truncated,false);
 assert.equal(snapshot.crossProviderCoverageComplete,false);
 assert.equal(JSON.stringify(snapshot).includes(config.apiKey),false);
 const signals=signalsFromBufferPerformance(snapshot,target);
 assert.equal(signals.length,1);
 const plan=planOrganicEditorial({targets:[target],history:[],signals,at,maxIdeas:1});
 assert.equal(plan.ideas[0].topic,"talent");
 assert.equal(plan.metricsAvailable,true);
});
test("unknown attribution and mismatched target cannot influence recommendations",async()=>{
 const fetcher=async()=>respond(payload([row({text:"External post without a Nara exact template"})]));
 const snapshot=await readBufferPerformance(config,at,fetcher);
 assert.equal(signalsFromBufferPerformance(snapshot,target).length,0);
 assert.equal(signalsFromBufferPerformance(snapshot,{...target,accountId:"not-the-same"}).length,0);
 assert.equal(signalsFromBufferPerformance(snapshot,{...target,channel:"facebook"}).length,0);
});
test("pagination is bounded, incomplete snapshots cannot prove no duplicates",async()=>{
 const ids=["remote-1","remote-2"];
 let count=0;
 const fetcher=async()=>respond(payload([row({id:ids[count++]})],true,"cursor-"+count));
 const snapshot=await readBufferPerformance(config,at,fetcher);
 assert.equal(snapshot.pages,2);
 assert.equal(snapshot.truncated,true);
 assert.equal(snapshot.crossProviderCoverageComplete,false);
 assert.equal(snapshot.posts.length,2);
});
test("malformed data, repeated post IDs, provider errors and unsafe cursors throw",async()=>{
 await assert.rejects(()=>readBufferPerformance(config,at,
   async()=>respond({errors:[{message:"Forbidden"}]})),/BUFFER_PERFORMANCE_INVALID_RESPONSE/);
 await assert.rejects(()=>readBufferPerformance(config,at,
   async()=>respond({data:{posts:{edges:[],pageInfo:{}}}})),/BUFFER_PERFORMANCE_INVALID_RESPONSE/);
 await assert.rejects(()=>readBufferPerformance(config,at,
   async()=>respond(payload([row(),row()]))),/BUFFER_PERFORMANCE_DUPLICATE/);
 await assert.rejects(()=>readBufferPerformance(config,at,
   async()=>respond(payload([row()],true,'bad"cursor'))),/BUFFER_PERFORMANCE_UNSAFE_PAGINATION/);
});
test("owner route only uses a server feature flag and never accepts client analytics claims",()=>{
 const route=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");
 assert.match(route,/GARCILOGA_NARA_BUFFER_PERFORMANCE_ENABLED/);
 assert.match(route,/GARCILOGA_NARA_BUFFER_API_KEY/);
 assert.match(route,/readBufferPerformance/);
 assert.match(route,/signalsFromBufferPerformance/);
 assert.match(route,/bufferPerformanceStatus/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.doesNotMatch(route,/export async function POST|publishPostNow|createPost\(/);
});

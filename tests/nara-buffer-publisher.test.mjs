import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  scheduleBufferOnce,getBufferDelivery,preflightBufferDuplicate
} from "../lib/nara/buffer-publisher.ts";

const now="2026-11-05T12:00:00.000Z";
const config={
  organizationId:"6aebe46b95256ef5ab1d9eba",
  channelId:"6aebe4a5e29c69a17167edfc",
  apiKey:"test-secret-not-real",
  text:"Garciloga: decisiones y oportunidades de aprender.",
  dueAt:"2026-11-06T12:00:00.000Z"
};
const respond=(data,status=200)=>new Response(JSON.stringify(data),{
  status,headers:{"Content-Type":"application/json"}
});
const accepted=(override={})=>({
  data:{createPost:{post:{
    id:"provider-post-1",text:config.text,channelId:config.channelId,
    status:"scheduled",dueAt:config.dueAt,sentAt:null,...override
  }}}
});
test("single createPost request schedules in Buffer; scheduled is NOT published",async()=>{
 const calls=[];
 const fetcher=async(url,opts)=>{calls.push({url,opts});return respond(accepted());};
 const result=await scheduleBufferOnce(config,now,fetcher);
 assert.deepEqual(result,{
   outcome:"accepted",id:"provider-post-1",status:"scheduled",
   dueAt:config.dueAt,sentAt:null
 });
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,"https://api.buffer.com");
 assert.equal(calls[0].opts.method,"POST");
 assert.equal(calls[0].opts.headers.Authorization,"Bearer "+config.apiKey);
 const query=JSON.parse(calls[0].opts.body).query;
 assert.match(query,/createPost\(input:/);
 assert.match(query,/schedulingType:automatic/);
 assert.match(query,/mode:customScheduled/);
 assert.match(query,/dueAt:/);
 assert.doesNotMatch(query,/shareNow|saveToDraft/);
 assert.equal(JSON.stringify(result).includes(config.apiKey),false);
});
test("GraphQL errors, typed errors, bad responses and timeout never retry",async()=>{
 for(const [sample,status] of [
  [{errors:[{message:"Unauthorised"}]},200],
  [{data:{createPost:{message:"validation"}}},200],
  [accepted({channelId:"wrong-channel"}),200],
  [accepted({text:"different"}),200],
  [accepted({id:"invalid id with spaces"}),200],
  [accepted({dueAt:"2026-11-07T12:00:00Z"}),200],
  [accepted({status:"draft"}),200],
  [{error:"Gateway timeout"},503]
 ]){
  let count=0;
  const result=await scheduleBufferOnce(config,now,async()=>{count++;return respond(sample,status);});
  assert.equal(count,1);
  assert.equal(result.outcome,"uncertain");
 }
 let calls=0;
 const result=await scheduleBufferOnce(config,now,async()=>{calls++;throw Error("network timeout");});
 assert.equal(calls,1);assert.equal(result.outcome,"uncertain");
});
test("future date, content, secret and organization validation fail before network",async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;return respond(accepted());};
 for(const overrides of [
  {dueAt:"2026-11-05T12:01:00Z"},
  {dueAt:"2026-11-10T12:00:00Z"},
  {text:""},
  {text:" leading spaces"},
  {text:"x".repeat(3001)},
  {channelId:"malformed ID"},
  {apiKey:"key\ninjected"}
 ]){
  await assert.rejects(()=>scheduleBufferOnce({...config,...overrides},now,fetcher));
 }
 assert.equal(calls,0);
});
test("preflight detects duplicate across scheduled, sent, draft and sending",async()=>{
 const statuses=["scheduled","sent","draft","sending","needs_approval","error"];
 for(const status of statuses){
   const duplicate={data:{posts:{
     edges:[{node:{id:"remote-1",text:config.text,channelId:config.channelId,status,dueAt:config.dueAt}}],
     pageInfo:{hasNextPage:false,endCursor:null}
   }}};
   const result=await preflightBufferDuplicate(config,async()=>respond(duplicate));
   assert.equal(result.complete,true);
   assert.equal(result.possibleDuplicate,true);
 }
});
test("partial or malformed preflight never authorizes a duplicate-free send",async()=>{
 let n=0;
 const partial=async()=>respond({data:{posts:{
   edges:[{node:{id:"post-"+(++n),text:"unrelated",channelId:config.channelId,status:"sent"}}],
   pageInfo:{hasNextPage:true,endCursor:"cursor"+n}
 }}});
 const result=await preflightBufferDuplicate(config,partial);
 assert.equal(result.complete,false);
 assert.equal(result.possibleDuplicate,false);
 assert.equal(result.scanned,4);
 const wrong=async()=>respond({data:{posts:{
   edges:[{node:{id:"remote",text:"anything",channelId:"another",status:"sent"}}],
   pageInfo:{hasNextPage:false,endCursor:null}
 }}});
 await assert.rejects(()=>preflightBufferDuplicate(config,wrong),/BUFFER_PREFLIGHT_UNTRUSTED/);
 const broken=async()=>respond({errors:[{message:"Forbidden"}]});
 await assert.rejects(()=>preflightBufferDuplicate(config,broken),/BUFFER_PREFLIGHT_FAILED/);
});
test("sent evidence must be fetched from the exact known provider post",async()=>{
 const calls=[];
 const fetched=await getBufferDelivery(config,"provider-post-1",async(url,opts)=>{
   calls.push({url,opts});
   return respond({data:{post:{
     id:"provider-post-1",channelId:config.channelId,text:config.text,
     status:"sent",dueAt:config.dueAt,sentAt:"2026-11-06T12:00:10Z",
     externalLink:"https://www.linkedin.com/posts/garciloga-confirmed"
   }}});
 });
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,"https://api.buffer.com");
 assert.match(JSON.parse(calls[0].opts.body).query,/post\(input:\{id:/);
 assert.equal(fetched.status,"sent");
 assert.equal(fetched.externalLink,"https://www.linkedin.com/posts/garciloga-confirmed");
 await assert.rejects(()=>getBufferDelivery(config,"bad id",async()=>respond({})),/BUFFER_POST_ID_INVALID/);
 await assert.rejects(()=>getBufferDelivery(config,"provider-post-1",async()=>
   respond({data:{post:{id:"provider-post-1",channelId:"wrong",text:config.text,status:"sent"}}})
 ),/BUFFER_DELIVERY_MISMATCH/);
});
test("cron worker cannot mutate without feature flags, shared secret and DB cutover",()=>{
 const worker=readFileSync(new URL("../app/api/cron/nara-buffer-publish/route.ts",import.meta.url),"utf8");
 const confirm=readFileSync(new URL("../app/api/cron/nara-buffer-confirm/route.ts",import.meta.url),"utf8");
 const sql=readFileSync(new URL("../supabase/migrations/20261105140000_nara_buffer_outbox_at_most_once.sql",import.meta.url),"utf8");
 for(const route of [worker,confirm]){
   assert.match(route,/CRON_SECRET/);
   assert.match(route,/timingSafeEqual/);
   assert.match(route,/createAdminSupabase/);
   assert.doesNotMatch(route,/export async function POST/);
 }
 assert.match(worker,/GARCILOGA_NARA_BUFFER_PUBLISH_ENABLED/);
 assert.match(worker,/nara_buffer_claim_next/);
 assert.match(worker,/preflightBufferDuplicate/);
 assert.match(worker,/scheduleBufferOnce/);
 assert.match(worker,/nara_buffer_record_scheduling/);
 assert.match(worker,/nara_buffer_verify_attempt/);
 assert.match(confirm,/nara_buffer_list_delivery_checks/);
 assert.match(confirm,/getBufferDelivery/);
 assert.match(confirm,/nara_buffer_confirm_delivery/);
 assert.match(sql,/cutover_verified_until<=p_now/);
 assert.match(sql,/v_exec\.active_executor<>'backend'/);
 assert.match(sql,/unique/);
 assert.match(sql,/status='external_scheduled'/);
 assert.match(sql,/status='published'/);
 assert.match(sql,/revoke execute on function nara\.claim_approved_publication/);
 assert.match(sql,/service_role/);
});

test("pre-send policy recheck cancels mutation if delegation changed",()=>{
 const sql=readFileSync(new URL("../supabase/migrations/20261105141500_nara_buffer_pre_send_policy_recheck.sql",import.meta.url),"utf8");
 assert.match(sql,/create or replace function public\.nara_buffer_verify_attempt/);
 assert.match(sql,/v_exec\.active_executor<>'backend'/);
 assert.match(sql,/v_exec\.cutover_verified_until<=now\(\)/);
 assert.match(sql,/v_policy\.enabled is not true/);
 assert.match(sql,/v_job\.autonomy_policy_revision is distinct from v_policy\.revision/);
 assert.match(sql,/v_attempt\.status='started'/);
 assert.match(sql,/revoke all on function public\.nara_buffer_verify_attempt/);
 assert.match(sql,/to service_role/);
});

test("phase5: nearby Buffer slot with DIFFERENT content is unsafe, across scheduled/sent/sending",async()=>{
 for(const status of ["scheduled","sent","sending"]){
  for(const minutes of [-30,0,30]){
   const dueAt=new Date(Date.parse(config.dueAt)+minutes*60_000).toISOString();
   const payload={data:{posts:{
    edges:[{node:{id:"remote-near",text:"Distinct unrelated campaign",
      channelId:config.channelId,status,dueAt}}],
    pageInfo:{hasNextPage:false,endCursor:null}
   }}};
   const result=await preflightBufferDuplicate(config,async()=>respond(payload));
   assert.equal(result.complete,true);
   assert.equal(result.possibleDuplicate,true,
     "Near-slot "+status+" with "+minutes+" minute offset must block");
  }
 }
});

test("phase5: different content beyond 30-minute slot does not assert false collision",async()=>{
 const payload={data:{posts:{
   edges:[{node:{id:"remote-later",text:"Different announcement",
     channelId:config.channelId,status:"scheduled",
     dueAt:new Date(Date.parse(config.dueAt)+31*60_000).toISOString()}}],
   pageInfo:{hasNextPage:false,endCursor:null}
 }}};
 const result=await preflightBufferDuplicate(config,async()=>respond(payload));
 assert.equal(result.complete,true);
 assert.equal(result.possibleDuplicate,false);
});

test("phase5: scheduled or sending with a missing/unparseable due date fail closed",async()=>{
 for(const status of ["scheduled","sending"]){
  for(const dueAt of [undefined,null,"bad-date"]){
   const payload={data:{posts:{
     edges:[{node:{id:"remote-bad",text:"Unrelated",channelId:config.channelId,status,dueAt}}],
     pageInfo:{hasNextPage:false,endCursor:null}
   }}};
   await assert.rejects(
     ()=>preflightBufferDuplicate(config,async()=>respond(payload)),
     /BUFFER_PREFLIGHT_UNTRUSTED_DUE_AT/
   );
  }
 }
});

test("phase5: Buffer preflight requests dueAt explicitly and never mutates",async()=>{
 const queries=[];
 const payload={data:{posts:{edges:[],pageInfo:{hasNextPage:false,endCursor:null}}}};
 const result=await preflightBufferDuplicate(config,async(url,init)=>{
  queries.push({url,method:init.method,query:JSON.parse(init.body).query});
  return respond(payload);
 });
 assert.equal(result.complete,true);
 assert.equal(result.possibleDuplicate,false);
 assert.equal(queries.length,1);
 assert.match(queries[0].query,/node \{id text channelId status dueAt\}/);
 assert.doesNotMatch(queries[0].query,/mutation|createPost/);
});

test("phase5: duplicate text still conflicts even on unscheduled draft",async()=>{
 const payload={data:{posts:{
   edges:[{node:{id:"remote-draft",text:config.text,
     channelId:config.channelId,status:"draft",dueAt:null}}],
   pageInfo:{hasNextPage:false,endCursor:null}
 }}};
 const result=await preflightBufferDuplicate(config,async()=>respond(payload));
 assert.equal(result.possibleDuplicate,true);
});

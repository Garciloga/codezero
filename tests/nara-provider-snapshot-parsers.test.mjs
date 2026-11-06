import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBufferPostPage, parseMetricoolScheduledPosts
} from "../lib/nara/provider-snapshot-parsers.ts";
import {reconcileExternalPosts} from "../lib/nara/external-reconciliation.ts";

const at="2026-11-05T12:00:00.000Z";
const bufferTarget={provider:"buffer",channel:"linkedin",accountId:"buffer_chan_1",
  accountIdentity:"linkedin:garciloga",label:"Garciloga LinkedIn"};
const metricoolTarget={provider:"metricool",channel:"facebook",accountId:"7325810",
  accountIdentity:"facebook:642226079584431",label:"Garciloga Facebook"};

test("Buffer parses only the selected channel and reports incomplete coverage",()=>{
 const result=parseBufferPostPage({
   edges:[
     {node:{id:"b1",text:"Hola",status:"scheduled",
       channelId:"buffer_chan_1",channelService:"linkedin"}},
     {node:{id:"b2",text:"Other account",status:"scheduled",
       channelId:"other",channelService:"linkedin"}},
     {node:{id:"b3",text:"Sent",status:"sent",
       channelId:"buffer_chan_1",channelService:"linkedin"}}
   ],
   pageInfo:{hasNextPage:false}
 },bufferTarget,at);
 assert.equal(result.complete,false);
 assert.equal(result.hasMore,false);
 assert.equal(result.invalidRows,1);
 assert.equal(result.observations.length,2);
 assert.equal(result.observations[0].status,"scheduled");
 assert.equal(result.observations[1].status,"unknown"); // SENT is not proof of publication
 const verdict=reconcileExternalPosts(
   {channel:"linkedin",accountIdentity:"linkedin:garciloga",text:"Hola"},
   result.observations,[],["buffer"],at
 );
 assert.equal(verdict.status,"missing_coverage");
});
test("Metricool scheduled snapshot never certifies entire provider history",()=>{
 const result=parseMetricoolScheduledPosts({data:[
   {id:101,uuid:"stable-uuid-a",text:"Hola México",
    providers:[{network:"facebook",status:"PENDING"}]},
   {id:102,uuid:"stable-uuid-b",text:"Instagram post",
    providers:[{network:"instagram",status:"PENDING"}]},
   {id:103,text:"Error status",providers:[{network:"facebook",status:"UNEXPECTED"}]}
 ]},metricoolTarget,at);
 assert.equal(result.complete,false);
 assert.equal(result.reason,"scheduled_posts_only");
 assert.equal(result.observations.length,1);
 assert.equal(result.observations[0].externalId,"stable-uuid-a");
 assert.equal(result.observations[0].status,"scheduled");
 assert.equal(result.invalidRows,1);
});
test("rejects wrong provider, corrupt response and untrusted timestamps",()=>{
 assert.throws(()=>parseBufferPostPage({},bufferTarget,at),/INVALID_BUFFER_RESPONSE/);
 assert.throws(()=>parseMetricoolScheduledPosts({},metricoolTarget,at),/INVALID_METRICOOL_RESPONSE/);
 assert.throws(()=>parseBufferPostPage({},metricoolTarget,at),/INVALID_BUFFER_TARGET/);
 assert.throws(()=>parseMetricoolScheduledPosts({},bufferTarget,at),/INVALID_METRICOOL_TARGET/);
 assert.throws(()=>parseBufferPostPage({},bufferTarget,"invalid"),/INVALID_BUFFER_TARGET/);
});

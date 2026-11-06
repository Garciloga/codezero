import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {summarizeConnectorSchedule} from "../lib/nara/connector-schedule-summary.ts";
import {parseMetricoolScheduledPosts} from "../lib/nara/provider-snapshot-parsers.ts";

const at="2026-11-05T20:00:00.000Z";
const obs=(remote_label,external_post_id,channel="facebook",due_at="2026-11-07T17:00:00.000Z",rest={})=>({
  provider:"metricool",channel,
  account_identity:channel+":garciloga",external_post_id,
  remote_label,reported_text:"Garciloga",due_at,
  observed_at:"2026-11-05T19:59:00.000Z",...rest
});

test("phase 32: counts pending and published Metricool states in CDMX weeks, not receipts",()=>{
 const report=summarizeConnectorSchedule([
   obs("PENDING","fb7"),
   obs("PENDING","fb10","facebook","2026-11-10T15:30:00.000Z"),
   obs("PUBLISHED","fb-pub","facebook","2026-11-05T16:30:00.000Z"),
   obs("PUBLISHED","insta-pub","instagram","2026-11-05T23:45:00.000Z"),
   obs("PENDING","tiktok-pending","tiktok","2026-11-07T00:00:00.000Z")
 ],at);
 assert.equal(report.networks.length,3);
 const fb=report.networks.find(x=>x.channel==="facebook");
 assert.equal(fb.scheduledCurrentWeek,1);
 assert.equal(fb.scheduledNextWeek,1);
 assert.equal(fb.publishedCurrentWeek,1);
 assert.equal(report.networks.find(x=>x.channel==="instagram").publishedCurrentWeek,1);
 assert.equal(report.networks.find(x=>x.channel==="tiktok").scheduledCurrentWeek,1);
 assert.equal(report.hasFreshMetricoolObservation,true);
 assert.equal(report.completeCoverage,false);
 assert.equal(report.authorizesScheduling,false);
 assert.equal(report.authorizesPublishing,false);
});

test("phase 32: latest cancel supersedes pending; older cancellation never hides newer pending",()=>{
 const earlier=obs("PENDING","same");
 const later={...earlier,remote_label:"CANCELLED",observed_at:"2026-11-05T20:00:00Z"};
 const report=summarizeConnectorSchedule([earlier,later],at);
 assert.equal(report.networks[0].scheduledCurrentWeek,0);
 assert.equal(report.networks[0].cancelled,1);
 assert.equal(report.supersededRows,1);
 const oldCancel={...earlier,remote_label:"CANCELLED",observed_at:"2026-11-05T19:30:00Z"};
 const active=summarizeConnectorSchedule([earlier,oldCancel],at);
 assert.equal(active.networks[0].scheduledCurrentWeek,1);
 assert.equal(active.networks[0].cancelled,0);
 assert.equal(active.supersededRows,1);
});

test("phase 32: ambiguous tie prefers active state to cancellation",()=>{
 const active=obs("PENDING","same");
 const cancelled={...active,remote_label:"CANCELLED"};
 for(const input of [[active,cancelled],[cancelled,active]]){
   const report=summarizeConnectorSchedule(input,at);
   assert.equal(report.networks[0].scheduledCurrentWeek,1);
   assert.equal(report.networks[0].cancelled,0);
 }
});

test("phase 32: stale and malformed entries never become complete evidence",()=>{
 const old=obs("PENDING","old","facebook",null,{
   observed_at:"2026-11-05T17:00:00Z"
 });
 const invalid=obs("UNSUPPORTED","bad");
 const future=obs("PENDING","future","facebook","2026-11-10T15:30:00Z",{
   observed_at:"2026-11-05T20:02:00Z"
 });
 const report=summarizeConnectorSchedule([old,invalid,future],at);
 assert.equal(report.checkedRows,1);
 assert.equal(report.invalidRows,2);
 assert.equal(report.networks[0].undated,1);
 assert.equal(report.networks[0].stale,1);
 assert.equal(report.hasFreshMetricoolObservation,false);
 assert.equal(report.completeCoverage,false);
 assert.throws(()=>summarizeConnectorSchedule({},at),/INVALID_CONNECTOR_SCHEDULE_INPUT/);
 assert.throws(()=>summarizeConnectorSchedule([],"bad-time"),/INVALID_CONNECTOR_SCHEDULE_INPUT/);
 assert.equal(summarizeConnectorSchedule([],at).networks.length,0);
 assert.equal(summarizeConnectorSchedule([],at).authorizesPublishing,false);
});

test("phase 32: ceiling is explicit; provider status with published is advisory only",()=>{
 const rows=Array.from({length:100},(_,i)=>obs("PENDING","p"+i));
 const report=summarizeConnectorSchedule(rows,at);
 assert.equal(report.observationLimitReached,true);
 assert.equal(report.checkedRows,100);
 assert.equal(report.networks[0].scheduledCurrentWeek,100);
 assert.equal(report.authorizesPublishing,false);
 const target={provider:"metricool",channel:"facebook",accountId:"7325810",
   accountIdentity:"facebook:garciloga",label:"Garciloga Facebook"};
 const parsed=parseMetricoolScheduledPosts({data:[
   {id:123,uuid:"stable-uuid",text:"Publicado",providers:[
     {network:"facebook",status:"PUBLISHED"}]}
 ]},target,at);
 assert.equal(parsed.observations[0].status,"published");
 assert.equal(parsed.complete,false);
 assert.equal(parsed.reason,"scheduled_posts_only");
});

test("phase 32: authenticated, read-only owner dashboard exposes network summary",()=>{
 const api=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/components/nara-editorial-ideas.tsx",import.meta.url),"utf8");
 assert.match(api,/requireOwner\(user\.id\)/);
 assert.match(api,/summarizeConnectorSchedule\(/);
 assert.match(api,/connectorScheduleSummary/);
 assert.match(ui,/connectorScheduleSummary\.networks/);
 assert.match(ui,/Las etiquetas PUBLISHED y SENT son observaciones/);
 assert.doesNotMatch(api,/export async function POST|createPost|nara_buffer_claim_next|set_executor/);
});

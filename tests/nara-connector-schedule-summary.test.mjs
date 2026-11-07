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

test("phase 33: shared three-piece organic cap counts all networks once, not per network",()=>{
 const report=summarizeConnectorSchedule([
   obs("PENDING","fb7"),
   obs("PENDING","fb10","facebook","2026-11-10T15:30:00.000Z"),
   obs("PUBLISHED","fb-pub","facebook","2026-11-05T16:30:00.000Z"),
   obs("PUBLISHED","insta-pub","instagram","2026-11-05T23:45:00.000Z"),
   obs("PENDING","tiktok","tiktok","2026-11-07T00:00:00.000Z"),
   {...obs("SENT","linkedin-pub","linkedin","2026-11-10T13:00:00.000Z"),provider:"buffer"}
 ],at);
 const cap=report.observedWeeklyOrganicCap;
 assert.equal(cap.weeklyLimit,3);
 assert.equal(cap.currentWeek,"2026-11-02");
 assert.equal(cap.nextWeek,"2026-11-09");
 assert.equal(cap.observedCurrentWeek,4);
 assert.equal(cap.observedNextWeek,2);
 assert.equal(cap.arithmeticRemainingCurrentWeek,0);
 assert.equal(cap.arithmeticRemainingNextWeek,1);
 assert.equal(cap.currentWeekObservedAtCap,true);
 assert.equal(cap.nextWeekObservedAtCap,false);
 assert.equal(cap.incompleteEvidence,false);
 assert.equal(cap.completeProviderInventory,false);
 assert.equal(cap.schedulingAuthorized,false);
 assert.equal(cap.publishingAuthorized,false);
});

test("phase 33: cancellation and duplicate observation do not inflate a shared weekly total",()=>{
 const pending=obs("PENDING","fb7");
 const cancelled={...pending,remote_label:"CANCELLED",
   observed_at:"2026-11-05T20:00:00Z"};
 const report=summarizeConnectorSchedule([
   pending,pending,cancelled,obs("PENDING","fb10","facebook","2026-11-10T15:30:00Z")
 ],at);
 assert.equal(report.observedWeeklyOrganicCap.observedCurrentWeek,0);
 assert.equal(report.observedWeeklyOrganicCap.observedNextWeek,1);
 assert.equal(report.observedWeeklyOrganicCap.incompleteEvidence,true);
 assert.equal(report.observedWeeklyOrganicCap.schedulingAuthorized,false);
});

test("phase 33: Mexico City week boundary is respected for Sunday night and Monday",()=>{
 const report=summarizeConnectorSchedule([
   obs("PENDING","sun","facebook","2026-11-09T05:59:00Z"),
   obs("PENDING","mon","facebook","2026-11-09T06:01:00Z")
 ],at);
 assert.equal(report.observedWeeklyOrganicCap.observedCurrentWeek,1);
 assert.equal(report.observedWeeklyOrganicCap.observedNextWeek,1);
});

test("phase 33: incomplete, expired, capped or absent observations cannot authorize publication",()=>{
 const old=obs("PENDING","old","facebook","2026-11-10T15:30:00Z",{
   observed_at:"2026-11-05T19:00:00Z"
 });
 const stale=summarizeConnectorSchedule([old],at).observedWeeklyOrganicCap;
 assert.equal(stale.allSampleRowsFresh,false);
 assert.equal(stale.incompleteEvidence,true);
 assert.equal(stale.arithmeticRemainingNextWeek,2);
 assert.equal(stale.schedulingAuthorized,false);
 assert.equal(summarizeConnectorSchedule([],at).observedWeeklyOrganicCap.incompleteEvidence,true);
 const capped=summarizeConnectorSchedule(
   Array.from({length:100},(_,i)=>obs("PENDING","id"+i)),at
 ).observedWeeklyOrganicCap;
 assert.equal(capped.incompleteEvidence,true);
 assert.equal(capped.observedCurrentWeek,100);
 assert.equal(capped.arithmeticRemainingCurrentWeek,0);
});

test("phase 33: owner-only editorial UI shows cross-network weekly cap without authorizing scheduling",()=>{
 const api=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/components/nara-editorial-ideas.tsx",import.meta.url),"utf8");
 assert.match(api,/requireOwner\(user\.id\)/);
 assert.match(api,/summarizeConnectorSchedule\(/);
 assert.match(ui,/Control orgánico · máximo 3 piezas por semana/);
 assert.match(ui,/observedWeeklyOrganicCap\.observedNextWeek/);
 assert.match(ui,/Ningún valor habilita programación ni publicación/);
 assert.doesNotMatch(api,/export async function POST/);
});

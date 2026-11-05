import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  composeEditorialText,planOrganicEditorial,usableEditorialSignals,inferEditorialTopic
} from "../lib/nara/editorial-intelligence.ts";

const at="2026-11-05T12:00:00Z";
const targets=[
 {provider:"buffer",channel:"linkedin",accountId:"buffer_account_1",
  accountIdentity:"linkedin:garciloga",label:"LinkedIn Garciloga"},
 {provider:"metricool",channel:"facebook",accountId:"metricool_account_1",
  accountIdentity:"facebook:garciloga",label:"Facebook Garciloga"}
];
const signal=(topic,impressions=150,interactions=15,observedAt="2026-11-04T12:00:00Z")=>
 ({source:"buffer",channel:"linkedin",topic,impressions,interactions,observedAt});

test("original copy exists in ES/EN, includes CTA and no fabricated outcomes",()=>{
 for (const topic of ["decisions","teams","growth","talent"]){
  for(const locale of ["es","en"]){
   const text=composeEditorialText(topic,locale,"linkedin");
   assert.match(text,/https:\/\/garciloga\.com/);
   assert.ok(text.length>80&&text.length<5000);
   assert.equal(inferEditorialTopic(text),topic);
   assert.doesNotMatch(text,/100%|garantizamos|guaranteed|clientes satisfechos|customers saved|cuesta \$|% de aumento/i);
  }
 }
 assert.match(composeEditorialText("teams","es","tiktok"),/Idea de guion/);
 assert.throws(()=>composeEditorialText("nonsense","es","linkedin"),/EDITORIAL_TOPIC_INVALID/);
});
test("cold start rotates three different themes across available targets, with ES/EN",()=>{
 const plan=planOrganicEditorial({targets,signals:[],history:[],at,maxIdeas:3});
 assert.equal(plan.ideas.length,3);
 assert.equal(plan.externalCoverageComplete,false);
 assert.equal(plan.autonomousDispatchAllowed,false);
 assert.equal(plan.source,"deterministic_templates");
 assert.equal(plan.metricsAvailable,false);
 assert.deepEqual(plan.ideas.map(i=>i.locale),["es","en","es"]);
 assert.equal(new Set(plan.ideas.map(i=>i.topic)).size,3);
 assert.ok(plan.ideas.every(i=>i.requiresExternalReconciliation));
 assert.ok(plan.ideas.every(i=>i.textOnlyEligible));
});
test("only recent, >=100-impression verified server samples influence topic choice",()=>{
 const eligible=usableEditorialSignals([
  signal("talent",150,25),
  signal("teams",15,15),
  signal("growth",500,500,"2026-08-04T12:00:00Z"),
  signal("decisions",200,250),
  signal("decisions",200,150,"2026-11-06T12:00:00Z"),
  {...signal("teams"),impressions:-1}
 ],at);
 assert.deepEqual(eligible.map(s=>s.topic),["talent"]);
 const winning=planOrganicEditorial({targets,signals:[signal("talent",150,25)],history:[],at,maxIdeas:1});
 assert.equal(winning.ideas[0].topic,"talent");
 assert.equal(winning.metricsAvailable,true);
 const cold=planOrganicEditorial({targets,signals:[signal("teams",15,12)],history:[],at,maxIdeas:1});
 assert.equal(cold.metricsAvailable,false);
});
test("recent repetition penalty favors another theme and does not invent outcomes",()=>{
 const history=[
  {channel:"linkedin",topic:"decisions",date:"2026-11-02T12:00:00Z"},
  {channel:"facebook",topic:"decisions",date:"2026-11-03T12:00:00Z"}
 ];
 const plan=planOrganicEditorial({targets,signals:[],history,at,maxIdeas:1});
 assert.notEqual(plan.ideas[0].topic,"decisions");
 assert.match(plan.ideas[0].reason,/Rotación editorial/);
});
test("media-only channels have a script, never become authorized text-only posts",()=>{
 const instagram=[{provider:"metricool",channel:"instagram",accountId:"metricool_ig_1",
  accountIdentity:"instagram:garciloga",label:"Garciloga Instagram"}];
 const plan=planOrganicEditorial({targets:instagram,signals:[],history:[],at});
 assert.equal(plan.ideas.length,3);
 for(const idea of plan.ideas){
  assert.equal(idea.format,"media_script");
  assert.equal(idea.textOnlyEligible,false);
  assert.equal(idea.requiresExternalReconciliation,true);
 }
});
test("invalid dates and ranking counts are rejected",()=>{
 assert.throws(()=>planOrganicEditorial({targets,signals:[],history:[],at:"invalid"}),/EDITORIAL_DATE_INVALID/);
 assert.throws(()=>planOrganicEditorial({targets,signals:[],history:[],at,maxIdeas:NaN}),/EDITORIAL_LIMIT_INVALID/);
 assert.equal(planOrganicEditorial({targets:[],signals:[],history:[],at}).ideas.length,0);
});
test("server route can only be read by the platform owner",()=>{
 const api=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");
 const desk=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../app/components/nara-editorial-ideas.tsx",import.meta.url),"utf8");
 assert.match(api,/GARCILOGA_NARA_QUEUE_ENABLED/);
 assert.match(api,/supabase\.auth\.getUser\(\)/);
 assert.match(api,/requireOwner\(user\.id\)/);
 assert.match(api,/consumeRateLimit\(/);
 assert.match(api,/nara_queue_owner_metric_samples/);
 assert.match(api,/nara_queue_owner_execution_state/);
 assert.match(api,/EXECUTOR_UNVERIFIED/);
 assert.match(api,/nara_queue_owner_list/);
 assert.match(api,/configuredTargets/);
 assert.match(api,/published:false/);
 assert.doesNotMatch(api,/export async function POST|publishPostNow|sendToBuffer|sendToMetricool/);
 assert.match(desk,/NaraEditorialIdeas/);
 assert.match(ui,/Ninguna propuesta se ha enviado o programado/);
});
test("metric snapshot SQL is immutable, scoped and never readable by normal users",()=>{
 const sql=readFileSync(new URL("../supabase/migrations/20261105133000_nara_marketing_metric_samples.sql",import.meta.url),"utf8");
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on nara\.marketing_metric_samples from public,anon,authenticated/);
 assert.match(sql,/grant select,insert on nara\.marketing_metric_samples to service_role/);
 assert.match(sql,/marketing_metric_sample_immutable/);
 assert.match(sql,/before update or delete/);
 assert.match(sql,/p\.role='owner' and p\.status='active'/);
 assert.match(sql,/revoke all on function public\.nara_queue_owner_metric_samples/);
 assert.match(sql,/where s\.workspace_id='garciloga-marketing'/);
});

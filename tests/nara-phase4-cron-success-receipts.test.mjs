import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const sql=readFileSync(new URL(
 "../supabase/migrations/20261109103000_nara_editorial_cron_success_receipts.sql",
 import.meta.url),"utf8");
const cron=readFileSync(new URL(
 "../app/api/cron/nara-editorial-plan/route.ts",import.meta.url),"utf8");
const route=readFileSync(new URL(
 "../app/api/admin/nara-phase3-readiness/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL(
 "../app/components/nara-phase3-readiness.tsx",import.meta.url),"utf8");
const config=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));

test("phase4: cron receipt is immutable, bounded, draft-only, and one per week",()=>{
 assert.match(sql,/create table if not exists nara\.editorial_cron_success_receipts/);
 assert.match(sql,/unique\(workspace_id,week_start\)/);
 assert.match(sql,/check\(idea_count=draft_count\)/);
 assert.match(sql,/check \(provider_contacted=false\)/);
 assert.match(sql,/check \(scheduled_count=0\)/);
 assert.match(sql,/check \(published_count=0\)/);
 assert.match(sql,/before update or delete on nara\.editorial_cron_success_receipts/);
 assert.match(sql,/nara\.reject_record_mutation\(\)/);
 assert.match(sql,/on conflict \(workspace_id,week_start\) do nothing/);
});

test("phase4: owner and standing zero-spend policy verified in SQL before receipt",()=>{
 assert.match(sql,/p\.role='owner' and p\.status='active'/);
 assert.match(sql,/v_policy\.paid_spend_allowed is not false/);
 assert.match(sql,/v_policy\.enabled is not true/);
 assert.match(sql,/cron_week_invalid/);
 assert.match(sql,/cron_week_ideas_incomplete/);
 assert.match(sql,/cron_week_drafts_incomplete/);
 assert.match(sql,/j\.status='draft'/);
 assert.match(sql,/j\.editorial_idea_id=i\.id/);
});

test("phase4: no client or anonymous role may write or call trusted receipt RPC",()=>{
 assert.match(sql,/revoke all on nara\.editorial_cron_success_receipts[\s\S]*?from public,anon,authenticated/);
 assert.match(sql,/revoke all on function public\.nara_editorial_record_successful_cron\(uuid,date\)[\s\S]*?from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.nara_editorial_record_successful_cron\(uuid,date\)[\s\S]*?to service_role/);
 assert.match(sql,/revoke all on function public\.nara_editorial_owner_latest_cron_success\(uuid\)[\s\S]*?from public,anon,authenticated/);
 assert.doesNotMatch(sql,/security definer/i);
});

test("phase4: successful cron receipt follows drafts and never enables provider writes",()=>{
 const record=cron.indexOf('db.rpc("nara_editorial_record_successful_cron"');
 const drafts=cron.indexOf('db.rpc("nara_editorial_materialize_drafts"');
 assert.ok(record>drafts,"Receipt must follow draft materialization");
 assert.match(cron,/draftsMode==="materialized"&&schedulingMode==="disabled"/);
 assert.match(cron,/EDITORIAL_COMPLETION_RECEIPT_UNAVAILABLE/);
 assert.match(cron,/cronCompletionReceipt/);
 assert.match(cron,/providerContacted:false/);
 assert.match(cron,/published:false/);
 assert.doesNotMatch(cron,/scheduleBufferOnce|nara_buffer_claim_next|nara_buffer_record_scheduling|createPost|updatePost/);
 assert.equal(config.crons.filter(x=>x.path==="/api/cron/nara-editorial-plan").length,1);
 assert.equal(config.crons.filter(x=>x.path==="/api/cron/nara-customer-success").length,1);
 // The customer monitor is independent of editorial publication scheduling.
});

test("phase4: authenticated owner reads proof without declaring scheduler provenance",()=>{
 assert.match(route,/server\.auth\.getUser\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/nara_editorial_owner_latest_cron_success/);
 assert.match(route,/latestAuthenticatedCronSuccess/);
 assert.match(route,/requiresFirstScheduledRunVerification:true/);
 assert.doesNotMatch(route,/export async function POST/);
 assert.match(ui,/Esta constancia no demuestra por sí sola/);
 assert.match(ui,/Traspaso no ejecutado/);
 assert.match(ui,/Fase 4 · Preparación del traspaso supervisado/);
});

test("phase4: no publisher handover or spend configuration is part of this migration",()=>{
 assert.doesNotMatch(sql,/update nara\.marketing_execution_authority|set active_executor|delete from nara\./i);
 assert.doesNotMatch(sql,/insert into nara\.buffer_outbound_attempts|nara_buffer_claim_next/i);
 assert.doesNotMatch(sql,/grant .* to (anon|authenticated)/i);
});

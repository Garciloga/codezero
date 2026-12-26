import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const route=readFileSync(new URL("../app/api/cron/nara-buffer-metrics/route.ts",import.meta.url),"utf8");
const sql=readFileSync(new URL("../supabase/migrations/20261105134500_nara_buffer_metrics_ingest.sql",import.meta.url),"utf8");
const performance=readFileSync(new URL("../lib/nara/buffer-performance.ts",import.meta.url),"utf8");

test("metric sync is disabled by default and cron-secret protected",()=>{
 for(const feature of [
  "GARCILOGA_NARA_QUEUE_ENABLED",
  "GARCILOGA_NARA_BUFFER_PERFORMANCE_ENABLED",
  "GARCILOGA_NARA_BUFFER_METRICS_INGEST_ENABLED",
  "CRON_SECRET"
 ])assert.ok(route.includes(feature));
 assert.match(route,/createHmac\("sha256"/);
 assert.match(route,/timingSafeEqual/);
 assert.match(route,/if\(!authorized\(request\)\)/);
 assert.match(route,/process\.env\.CRON_SECRET/);
 assert.match(route,/secret\.length<32/);
 assert.doesNotMatch(route,/export async function POST|createPost\(|publishPost|sendToMetricool/);
});
test("metric sync uses a verified server account and does not authorize publishing",()=>{
 assert.match(route,/configuredTargets/);
 assert.match(route,/t\.accountId===channelId/);
 assert.match(route,/t\.accountIdentity\.startsWith\("linkedin:"\)/);
 assert.match(route,/readBufferPerformance/);
 assert.match(route,/hasUsableRankingSignal/);
 assert.match(route,/crossProviderCoverageComplete:false/);
 assert.match(route,/published:false/);
 assert.match(route,/samplesInserted/);
 assert.match(performance,/status: \[sent\]/);
});
test("DB ingestion is service-only, idempotent and bounded",()=>{
 assert.match(sql,/p_account_identity !~ '\^linkedin:/);
 assert.match(sql,/jsonb_array_length\(p_records\) > 50/);
 assert.match(sql,/insert into nara\.marketing_metric_samples/);
 assert.match(sql,/on conflict \(provider,account_identity,external_post_id,observed_at\)/);
 assert.match(sql,/do nothing/);
 assert.match(sql,/revoke all on function public\.nara_record_buffer_metric_samples/);
 assert.match(sql,/grant execute on function public\.nara_record_buffer_metric_samples/);
 assert.match(sql,/to service_role/);
});
test("analytics summary uses latest observation per provider post",()=>{
 assert.match(sql,/distinct on \(s\.provider,s\.account_identity,s\.external_post_id\)/);
 assert.match(sql,/s\.observed_at desc,s\.id desc/);
 assert.match(sql,/s\.workspace_id='garciloga-marketing'/);
 assert.match(sql,/p\.role='owner' and p\.status='active'/);
});

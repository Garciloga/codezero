import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const config=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
const pathToRoute="../app/api/cron/nara-editorial-plan/route.ts";
const route=readFileSync(new URL(pathToRoute,import.meta.url),"utf8");
const publisher=readFileSync(new URL("../app/api/cron/nara-buffer-publish/route.ts",import.meta.url),"utf8");

test("phase 1: the editorial cron remains the only weekly non-publishing Nara marketing cron",()=>{
  const planned=config.crons.filter(c=>c.path==="/api/cron/nara-editorial-plan");
  assert.deepEqual(planned,[{path:"/api/cron/nara-editorial-plan",schedule:"15 13 * * 1"}]);
  const customer=config.crons.filter(c=>c.path==="/api/cron/nara-customer-success");
  assert.deepEqual(customer,[{path:"/api/cron/nara-customer-success",schedule:"45 13 * * *"}]);
  assert.ok(!config.crons.some(c=>/nara-buffer-publish|nara-buffer-confirm|nara-editorial-autoschedule/.test(c.path)));
});

test("phase 1: editorial cron requires strong auth and opt-in flags",()=>{
  assert.match(route,/GARCILOGA_NARA_QUEUE_ENABLED/);
  assert.match(route,/GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED/);
  assert.match(route,/CRON_SECRET/);
  assert.match(route,/timingSafeEqual/);
  assert.match(route,/OWNER_NOT_CONFIGURED/);
  assert.match(route,/GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED/);
});

test("phase 1: cron creates drafts but no schedules or remote publications when autoschedule is off",()=>{
  assert.match(route,/nara_editorial_prepare_week/);
  assert.match(route,/nara_editorial_materialize_drafts/);
  assert.match(route,/GARCILOGA_NARA_EDITORIAL_AUTOSCHEDULE_ENABLED/);
  assert.match(route,/providerContacted:false/);
  assert.match(route,/published:false/);
  assert.doesNotMatch(route,/scheduleBufferOnce|nara_buffer_claim_next|nara_buffer_record_scheduling|updatePost|createPost/);
  assert.match(publisher,/GARCILOGA_NARA_BUFFER_PUBLISH_ENABLED/);
});

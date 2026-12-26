import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  classifyNaraCronOrigin,
  NARA_WEEKLY_CRON_EXPRESSION
} from "../lib/nara/cron-origin-hint.ts";

const headers=(values={})=>new Headers(values);

test("cron provenance hint only accepts matching Vercel signal headers",()=>{
 assert.equal(classifyNaraCronOrigin(headers({
   "user-agent":"vercel-cron/1.0",
   "x-vercel-cron-schedule":"15 13 * * 1"
 })),"vercel_cron_headers_present");
 assert.equal(classifyNaraCronOrigin(headers({
   "user-agent":" VERCEL-CRON/1.0 ",
   "x-vercel-cron-schedule":" 15 13 * * 1 "
 })),"vercel_cron_headers_present");
});

test("cron provenance hint rejects absent, wrong or incomplete headers",()=>{
 for(const values of [
  {},{"user-agent":"vercel-cron/1.0"},
  {"x-vercel-cron-schedule":"15 13 * * 1"},
  {"user-agent":"curl/8.0","x-vercel-cron-schedule":"15 13 * * 1"},
  {"user-agent":"vercel-cron/1.0","x-vercel-cron-schedule":"0 13 * * 1"},
  {"user-agent":"vercel-cron/1.0, other","x-vercel-cron-schedule":"15 13 * * 1"}
 ])assert.equal(classifyNaraCronOrigin(headers(values)),"manual_or_unknown");
});

test("cron hint is not an authorization and mirrors exact deployment schedule",()=>{
 const config=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
 const job=config.crons.find(c=>c.path==="/api/cron/nara-editorial-plan");
 assert.ok(job);
 assert.equal(job.schedule,NARA_WEEKLY_CRON_EXPRESSION);
 const helper=readFileSync(new URL("../lib/nara/cron-origin-hint.ts",import.meta.url),"utf8");
 assert.match(helper,/MUST NEVER be used to authorize/);
 const route=readFileSync(new URL("../app/api/cron/nara-editorial-plan/route.ts",import.meta.url),"utf8");
 const guard=route.indexOf("if(!cronAuthorized(request))");
 const origin=route.indexOf("classifyNaraCronOrigin(request.headers)");
 assert.ok(guard>0 && origin>guard);
 assert.match(route,/nara_editorial_cron_authenticated/);
 assert.match(route,/nara_editorial_cron_completed/);
 assert.match(route,/providerContacted:false/);
 assert.match(route,/published:false/);
 assert.doesNotMatch(route,/console\.(?:info|log|warn|error)\([^\n]*CRON_SECRET/);
});

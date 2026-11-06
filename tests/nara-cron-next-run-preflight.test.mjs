import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 NARA_EDITORIAL_CRON_UTC,nextNaraEditorialCronUtc
} from "../lib/nara/cron-next-run.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("F5-13: Friday evening predicts Monday 9 Nov 07:15 Mexico City",()=>{
 assert.equal(
   nextNaraEditorialCronUtc("2026-11-06T22:52:00.000Z"),
   "2026-11-09T13:15:00.000Z"
 );
});

test("F5-13: near-boundary Monday slots are strictly future",()=>{
 assert.equal(
  nextNaraEditorialCronUtc("2026-11-09T13:14:59.999Z"),
  "2026-11-09T13:15:00.000Z"
 );
 assert.equal(
  nextNaraEditorialCronUtc("2026-11-09T13:15:00.000Z"),
  "2026-11-16T13:15:00.000Z"
 );
 assert.equal(
  nextNaraEditorialCronUtc("2026-11-09T13:15:01.000Z"),
  "2026-11-16T13:15:00.000Z"
 );
});

test("F5-13: month/year rollover remains Monday 13:15 UTC",()=>{
 assert.equal(nextNaraEditorialCronUtc("2026-12-31T23:59:59Z"),
  "2027-01-04T13:15:00.000Z");
 assert.equal(nextNaraEditorialCronUtc("2026-11-08T23:59:59Z"),
  "2026-11-09T13:15:00.000Z");
});

test("F5-13: malformed reference time never creates an invented schedule",()=>{
 for(const value of ["", "invalid", "2026-99-45", "garciloga"]){
  assert.throws(()=>nextNaraEditorialCronUtc(value),/NARA_CRON_INVALID_REFERENCE_TIME/);
 }
});

test("F5-13: projected schedule matches deployed source declaration and no second publisher cron",()=>{
 const cfg=JSON.parse(read("vercel.json"));
 assert.equal(NARA_EDITORIAL_CRON_UTC,"15 13 * * 1");
 assert.equal(cfg.crons.filter(x=>x.path==="/api/cron/nara-editorial-plan").length,1);
 assert.equal(cfg.crons.find(x=>x.path==="/api/cron/nara-editorial-plan").schedule,
  NARA_EDITORIAL_CRON_UTC);
 assert.equal(cfg.crons.filter(x=>/nara.*(publish|confirm)/i.test(x.path)).length,0);
});

test("F5-13: only authenticated owner receives advisory UTC projection, no secrets or writes",()=>{
 const route=read("app/api/admin/nara-phase3-readiness/route.ts");
 const ui=read("app/components/nara-phase3-readiness.tsx");
 assert.match(route,/server\.auth\.getUser\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/cronNextExpectedAtUtc:nextNaraEditorialCronUtc\(observedAt\)/);
 assert.match(route,/cronRegisteredOnVercelVerified:false/);
 assert.match(route,/Cache-Control":"private, no-store"/);
 assert.doesNotMatch(route,/export async function POST|nara_buffer_claim_next|scheduleBufferOnce|createPost/);
 assert.match(ui,/Registro activo del cron en Vercel/);
 assert.match(ui,/no demuestra que Vercel vaya a invocarlo/);
 assert.match(ui,/cronRegisteredOnVercelVerified/);
});

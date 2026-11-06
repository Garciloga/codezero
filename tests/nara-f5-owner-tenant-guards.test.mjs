import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const routes=[
 "app/api/admin/nara-editorial/route.ts",
 "app/api/admin/nara-phase3-readiness/route.ts"
];

test("F5-17: owner routes verify server auth and active owner BEFORE elevated DB client",()=>{
 for(const path of routes){
  const code=read(path);
  const session=code.indexOf(".auth.getUser()");
  const owner=code.indexOf("requireOwner(user.id)");
  const db=code.indexOf("const db = createAdminSupabase()");
  const dbCompact=code.indexOf("const db=createAdminSupabase()");
  const privileged=Math.max(db,dbCompact);
  assert.ok(session>=0,path+" must verify the session with getUser");
  assert.ok(owner>session,path+" must check owner after session");
  assert.ok(privileged>owner,path+" must create privileged DB client after owner");
  assert.match(code,/if\s*\(error\s*\|\|\s*!user\)\s*return\s+\w+\(\{error:"FORBIDDEN"\},403\)/);
  assert.match(code,/catch\s*\{\s*return\s+\w+\(\{error:"FORBIDDEN"\},403\)/);
 }
});

test("F5-17: owner role is read from server-side active profile, not client claims",()=>{
 const admin=read("lib/admin.ts");
 assert.match(admin,/\.from\("profiles"\)/);
 assert.match(admin,/\.select\("role,status"\)/);
 assert.match(admin,/\.eq\("id",\s*userId\)/);
 assert.match(admin,/data\.status\s*!==\s*"active"/);
 assert.match(admin,/data\.role\s*!==\s*"owner"/);
 assert.doesNotMatch(admin,/user_metadata|raw_user_meta_data/);
});

test("F5-17: caller-supplied URL parameters cannot replace authenticated actor",()=>{
 for(const path of routes){
  const route=read(path);
  assert.match(route,/p_actor\s*:\s*user\.id/);
  assert.doesNotMatch(route,/request\.nextUrl\.searchParams\.get\(["'](?:p_actor|ownerId|userId)/);
  assert.doesNotMatch(route,/params\.(?:p_actor|userId|ownerId)/);
  assert.doesNotMatch(route,/export\s+async\s+function\s+(?:POST|PUT|PATCH|DELETE)\s*\(/);
 }
});

test("F5-17: owner dashboards are GET-only, private, uncached and bounded",()=>{
 for(const path of routes){
  const route=read(path);
  assert.match(route,/Cache-Control["']?\s*:\s*["']private, no-store["']/);
  assert.match(route,/export\s+async\s+function\s+GET\s*\(/);
  assert.match(route,/consumeRateLimit\(/);
  assert.match(route,/GARCILOGA_NARA_QUEUE_ENABLED/);
  assert.doesNotMatch(route,/export\s+async\s+function\s+POST\s*\(/);
 }
});

test("F5-17: marketing diagnostics never become a second publisher",()=>{
 const readiness=read(routes[1]);
 const editorial=read(routes[0]);
 assert.match(readiness,/assessNaraPhase5Shadow/);
 assert.match(readiness,/independentMetricoolPending:true/);
 assert.match(editorial,/published:false/);
 assert.match(editorial,/requiresExternalReconciliation:true/);
 for(const code of [readiness,editorial]){
  assert.doesNotMatch(code,/scheduleBufferOnce\(|nara_buffer_claim_next|createPost\(/);
 }
});

test("F5-17: cron routes separately check secret and publicator stays disabled by default",()=>{
 const planner=read("app/api/cron/nara-editorial-plan/route.ts");
 const publisher=read("app/api/cron/nara-buffer-publish/route.ts");
 for(const code of [planner,publisher]){
  assert.match(code,/cronAuthorized\(request\)/);
  assert.match(code,/secret\.length\s*<\s*32/);
  assert.match(code,/timingSafeEqual\(/);
  const authCheck=code.indexOf("if(!cronAuthorized(request))");
  const adminClient=code.indexOf("const db=createAdminSupabase()");
  assert.ok(authCheck>=0&&adminClient>authCheck);
 }
 assert.match(publisher,/GARCILOGA_NARA_BUFFER_PUBLISH_ENABLED!=="1"/);
 assert.match(planner,/providerContacted:false/);
});

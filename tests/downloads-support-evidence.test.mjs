import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {getAndroidApkRelease} from "../lib/mobile-downloads.mjs";
import {APPROVED_ANDROID_RELEASE} from '../lib/android-approved-release.mjs';
import {SUPPORT_MODULES,isSupportModule,supportModuleLabel} from "../lib/support-modules.mjs";
const source = p => readFileSync(new URL("../"+p,import.meta.url),"utf8");
const env = {GARCILOGA_ANDROID_APK_PUBLISHED:"1",GARCILOGA_ANDROID_APK_URL:"https://example.org/releases/garciloga.apk",
 GARCILOGA_ANDROID_APK_VERSION:"1.0.4",GARCILOGA_ANDROID_APK_SHA256:"a".repeat(64)};
test("Android uses the owner-approved fallback; explicit releases still require TLS, version and hash", () => {
  assert.deepEqual(getAndroidApkRelease({}),APPROVED_ANDROID_RELEASE);
  assert.deepEqual(getAndroidApkRelease(env),{url:env.GARCILOGA_ANDROID_APK_URL,version:"1.0.4",sha256:"a".repeat(64)});
  for(const changes of [{GARCILOGA_ANDROID_APK_PUBLISHED:"0"},{GARCILOGA_ANDROID_APK_URL:"http://example.org/a.apk"},{GARCILOGA_ANDROID_APK_URL:"https://user:pass@example.org/a.apk"},
    {GARCILOGA_ANDROID_APK_SHA256:"invalid"},{GARCILOGA_ANDROID_APK_VERSION:"debug"}]) {
    assert.equal(getAndroidApkRelease({...env,...changes}),null);
  }
});
test("Support module selector has stable unique keys and fallback",()=>{
  assert.ok(SUPPORT_MODULES.length>=20);
  assert.equal(new Set(SUPPORT_MODULES.map(x=>x.id)).size,SUPPORT_MODULES.length);
  assert.ok(SUPPORT_MODULES.every(x=>isSupportModule(x.id)));
  assert.equal(isSupportModule("not-existent"),false);
  assert.equal(supportModuleLabel("android"),"Aplicación Android");
  assert.equal(supportModuleLabel("unknown"),"No identificado");
});
test("Ticket API enforces auth, private image conversion and cleanup on RPC failure",()=>{
  const api=source("app/api/support/tickets/route.ts");
  const sql=source("supabase/migrations/20261015120000_support_ticket_module_evidence.sql");
  const reader=source("app/api/support/tickets/[id]/evidence/route.ts");
  assert.match(api,/isTrustedBrowserRequest\(req\)/);
  assert.match(api,/getUser\(\)/);
  assert.match(api,/isSupportModule\(affectedModule\)/);
  assert.match(api,/normalizeSupportEvidence/);
  assert.match(api,/upload\(evidencePath,image/);
  assert.match(api,/remove\(\[evidencePath\]\)/);
  assert.match(sql,/false,2097152,array\['image\/webp'\]/);
  assert.match(sql,/p_payload \? 'evidence_id'/);
  assert.match(reader,/eq\("user_id",user.id\)/);
  assert.match(reader,/requireAdmin\(user.id\)/);
  assert.match(reader,/"Cache-Control": "private, no-store"/);
});

test("Support SQL is a single balanced function and preserves ticket actions", () => {
  const sql = source("supabase/migrations/20261015120000_support_ticket_module_evidence.sql");
  assert.equal((sql.match(/create or replace function public\.mutate_support_ticket/g) ?? []).length, 1);
  assert.equal((sql.match(/insert into public\.support_tickets\(/g) ?? []).length, 1);
  assert.equal((sql.match(/\$\$/g) ?? []).length, 2);
  assert.match(sql, /'INVALID_IMAGE_ID'; end if;/);
  assert.match(sql, /jsonb_typeof\(p_payload->'evidence_id'\) <> 'string'/);
  assert.match(sql, /\[0-9a-f\]\{12\}\$'/);
  assert.match(sql, /on conflict \(id\) do update set[\s\S]*public = false/);
  assert.match(sql, /if p_action='reply' then/);
  assert.match(sql, /elsif p_action='update' then/);
  assert.match(sql, /grant execute on function public\.mutate_support_ticket[\s\S]*to service_role;/);
  assert.match(sql, /\ncommit;\s*$/);
});
